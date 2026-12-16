import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { systemUsersApi } from '../services/api';
import type { SystemUser, UserRole, UnitId } from '../../types';
import type { User } from '@supabase/supabase-js';

interface AuthContextType {
    user: User | null;
    systemUser: SystemUser | null;
    role: UserRole | null;
    assignedUnit: UnitId | null;
    loading: boolean;
    signIn: (email: string, password: string) => Promise<void>;
    signOut: () => Promise<void>;
    reloadCurrentUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [systemUser, setSystemUser] = useState<SystemUser | null>(null);
    const [loading, setLoading] = useState(true);
    const currentUserIdRef = useRef<string | null>(null);

    useEffect(() => {
        // Check active session and validate against GoTrue server (blocks revoked sessions immediately)
        supabase.auth.getSession()
            .then(async ({ data: { session } }) => {
                if (!session?.user?.email) {
                    currentUserIdRef.current = null;
                    setUser(null);
                    setSystemUser(null);
                    setLoading(false);
                    return;
                }
                const { data: userData, error: userError } = await supabase.auth.getUser();
                if (userError || !userData?.user) {
                    await signOut();
                    setLoading(false);
                    return;
                }
                currentUserIdRef.current = userData.user.id;
                setUser(userData.user);
                await loadSystemUser(userData.user.email || session.user.email);
            })
            .catch((err) => {
                console.error('Error fetching auth session:', err);
                currentUserIdRef.current = null;
                setUser(null);
                setSystemUser(null);
                setLoading(false);
            });

        // Listen for auth changes — ignora TOKEN_REFRESHED / re-emissões do mesmo usuário ao trocar de aba
        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            const incomingUser = session?.user ?? null;

            if (event === 'SIGNED_OUT' || !incomingUser) {
                currentUserIdRef.current = null;
                setUser(null);
                setSystemUser(null);
                setLoading(false);
                return;
            }

            if (event === 'TOKEN_REFRESHED' || currentUserIdRef.current === incomingUser.id) {
                return;
            }

            currentUserIdRef.current = incomingUser.id;
            setUser(incomingUser);
            if (incomingUser.email) {
                loadSystemUser(incomingUser.email);
            } else {
                setSystemUser(null);
                setLoading(false);
            }
        });

        return () => subscription.unsubscribe();
    }, []);

    // Ouvir alterações em tempo real (Supabase Realtime) na tabela system_users
    useEffect(() => {
        if (!user?.email) return;

        const cleanEmail = user.email.trim().toLowerCase();

        const channel = supabase
            .channel('system_user_changes')
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'system_users'
                },
                (payload) => {
                    const row: any = payload.new;
                    if (row && row.email && row.email.trim().toLowerCase() === cleanEmail) {
                        setSystemUser({
                            id: row.id,
                            name: row.name,
                            email: row.email,
                            role: row.role,
                            unitId: row.unit_id,
                            avatarUrl: row.avatar_url,
                            customPermissions: row.custom_permissions || []
                        });
                    }
                }
            )
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    supabase.removeChannel(channel);
                }
            });

        return () => {
            supabase.removeChannel(channel);
        };
    }, [user?.email]);

    async function loadSystemUser(email: string) {
        try {
            const sysUser = await systemUsersApi.getByEmail(email);
            setSystemUser(sysUser);
        } catch (error) {
            console.error('Error loading system user:', error);
            setSystemUser(null);
        } finally {
            setLoading(false);
        }
    }

    async function reloadCurrentUser() {
        if (user?.email) {
            await loadSystemUser(user.email);
        }
    }

    async function signIn(email: string, password: string) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
    }

    async function signOut() {
        try {
            // Tenta revogar a sessão no servidor (GoTrue) primeiro para invalidar refresh tokens
            const { error } = await supabase.auth.signOut();
            if (error) {
                await supabase.auth.signOut({ scope: 'local' });
            }
        } catch (error) {
            console.warn('Aviso no signOut do Supabase (prosseguindo com limpeza local):', error);
            try {
                await supabase.auth.signOut({ scope: 'local' });
            } catch {
                // Ignora erro secundário de limpeza local
            }
        } finally {
            // Garante reset imediato do estado da aplicação
            currentUserIdRef.current = null;
            setUser(null);
            setSystemUser(null);

            // Limpa tokens, chaves de sessão e caches sensíveis no localStorage e sessionStorage
            try {
                const keysToRemove: string[] = [];
                for (let i = 0; i < localStorage.length; i++) {
                    const key = localStorage.key(i);
                    if (
                        key &&
                        (key.startsWith('sb-') ||
                            key.includes('auth-token') ||
                            key.includes('supabase') ||
                            key === 'fisiostar_audit_logs')
                    ) {
                        keysToRemove.push(key);
                    }
                }
                keysToRemove.forEach(k => localStorage.removeItem(k));
                sessionStorage.clear();
            } catch (storageErr) {
                console.warn('Erro ao limpar storage de autenticação:', storageErr);
            }
        }
    }

    const value: AuthContextType = {
        user,
        systemUser,
        role: systemUser?.role ?? null,
        assignedUnit: systemUser?.unitId ?? null,
        loading,
        signIn,
        signOut,
        reloadCurrentUser
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}
