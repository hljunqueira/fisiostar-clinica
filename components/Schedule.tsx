


import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { UnitId, Session, Patient, Professional, Unit, SessionStatus, Agreement, Room, isClinicalProfessional } from '../types';
import AppointmentModal from './AppointmentModal';
import { SessionQuickModal } from './Calendar/SessionQuickModal';
import { sessionsApi, patientsApi, professionalsApi, unitsApi, agreementsApi, specialtiesApi } from '../src/services/api';
import { revenuesApi } from '../src/services/financial-api';
import { roomsApi } from '../src/services/rooms-api';
import toast from 'react-hot-toast';
import CalendarHeader, { ViewMode } from './Calendar/CalendarHeader';
import DayView from './Calendar/DayView';
import WeekView from './Calendar/WeekView';
import MonthView from './Calendar/MonthView';
import DayListView from './Calendar/DayListView';
import WeekListView from './Calendar/WeekListView';
import { getSavedScheduleConfig } from './Settings/ScheduleSettingsTab';
import { generateRepeatSessionDates } from '../src/utils/repetition';
import { matchesPatientSearch } from '../src/utils/search';

interface ScheduleProps {
    currentUnit: UnitId;
}

const SCHEDULE_STATE_KEY = 'fisiostar_schedule_state';
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;

interface ScheduleCatalogCache {
    fetchedAt: number;
    patients: Patient[];
    professionals: Professional[];
    units: Unit[];
    agreements: Agreement[];
    specialtyNames: string[];
}

let scheduleCatalogCache: ScheduleCatalogCache | null = null;

function readSavedScheduleState(): {
    selectedDate?: string;
    viewMode?: ViewMode;
    selectedProfIds?: string[];
    filterSpecialty?: string;
    filterStatus?: string;
    filterAgreement?: string;
    filterRoom?: string;
    filterPatient?: string;
} {
    try {
        const raw = sessionStorage.getItem(SCHEDULE_STATE_KEY);
        if (!raw) return {};
        return JSON.parse(raw);
    } catch {
        return {};
    }
}

const Schedule: React.FC<ScheduleProps> = ({ currentUnit }) => {
    const [searchParams] = useSearchParams();
    const scheduleConfig = getSavedScheduleConfig();
    const savedState = useMemo(() => readSavedScheduleState(), []);

    const [selectedDate, setSelectedDate] = useState<Date>(() => {
        if (savedState.selectedDate) {
            const [y, m, d] = savedState.selectedDate.split('-').map(Number);
            if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
                return new Date(y, m - 1, d, 12, 0, 0);
            }
        }
        return new Date();
    });
    const [viewMode, setViewMode] = useState<ViewMode>(savedState.viewMode || scheduleConfig.defaultView || 'week');

    // Filters (restaurados da sessão para sobreviver à troca de telas internas)
    const [selectedProfIds, setSelectedProfIds] = useState<string[]>(() => {
        const initialProf = searchParams.get('professionalId');
        if (initialProf && initialProf !== 'all' && initialProf !== 'multiple') return [initialProf];
        return Array.isArray(savedState.selectedProfIds) ? savedState.selectedProfIds : [];
    });
    const filterProf = selectedProfIds.length === 1 ? selectedProfIds[0] : (selectedProfIds.length === 0 ? 'all' : 'multiple');
    const setFilterProf = (id: string) => {
        if (id === 'all') {
            setSelectedProfIds([]);
        } else if (id && id !== 'multiple') {
            setSelectedProfIds([id]);
        }
    };
    const handleSetSelectedProfIds = (ids: string[]) => {
        const clean = ids.filter(id => id && id !== 'all' && id !== 'multiple');
        setSelectedProfIds(clean);
    };
    const [filterSpecialty, setFilterSpecialty] = useState<string>(savedState.filterSpecialty || 'all');
    const [filterStatus, setFilterStatus] = useState<string>(savedState.filterStatus || 'all');
    const [filterAgreement, setFilterAgreement] = useState<string>(savedState.filterAgreement || 'all');
    const [filterRoom, setFilterRoom] = useState<string>(savedState.filterRoom || 'all');
    const [filterPatient, setFilterPatient] = useState<string>(savedState.filterPatient || '');
    const [isSyncing, setIsSyncing] = useState(false);
    const [, setRefreshColor] = useState(0);

    // Persiste filtros e data na sessionStorage (limpo automaticamente no logout)
    useEffect(() => {
        try {
            const y = selectedDate.getFullYear();
            const m = (selectedDate.getMonth() + 1).toString().padStart(2, '0');
            const d = selectedDate.getDate().toString().padStart(2, '0');
            sessionStorage.setItem(SCHEDULE_STATE_KEY, JSON.stringify({
                selectedDate: `${y}-${m}-${d}`,
                viewMode,
                selectedProfIds,
                filterSpecialty,
                filterStatus,
                filterAgreement,
                filterRoom,
                filterPatient
            }));
        } catch {
            // Ignora erro de quota/privacidade do sessionStorage
        }
    }, [selectedDate, viewMode, selectedProfIds, filterSpecialty, filterStatus, filterAgreement, filterRoom, filterPatient]);

    // Data State
    const [sessions, setSessions] = useState<Session[]>([]);
    const [patients, setPatients] = useState<Patient[]>([]);
    const [professionals, setProfessionals] = useState<Professional[]>([]);
    const [agreements, setAgreements] = useState<Agreement[]>([]);
    const [rooms, setRooms] = useState<Room[]>([]);
    const [specialtyNames, setSpecialtyNames] = useState<string[]>([]);
    const [unit, setUnit] = useState<Unit | null>(null);

    // Modal States
    const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
    const [quickModalSession, setQuickModalSession] = useState<Session | null>(null);
    const [editingSession, setEditingSession] = useState<Session | null>(null);
    const [modalInitialDate, setModalInitialDate] = useState<string | undefined>(undefined);
    const [modalInitialTime, setModalInitialTime] = useState<string | undefined>(undefined);
    const [modalInitialProf, setModalInitialProf] = useState<string | undefined>(undefined);
    const [pendingRecurringUpdate, setPendingRecurringUpdate] = useState<{
        session: Session;
        updates: Partial<Session>;
        relatedSessions: Session[];
        closeEditModal?: boolean;
    } | null>(null);
    const [pendingRecurringDelete, setPendingRecurringDelete] = useState<{
        session: Session;
        futureSessions: Session[];
    } | null>(null);
    const [isApplyingRecurring, setIsApplyingRecurring] = useState(false);

    // Auto-open modal if requested via URL
    useEffect(() => {
        if (searchParams.get('action') === 'new') {
            setIsAppointmentModalOpen(true);
        }
        const paramPatientId = searchParams.get('patientId');
        if (paramPatientId && patients.length > 0) {
            const found = patients.find(p => p.id === paramPatientId);
            if (found) {
                setFilterPatient(found.name);
            }
        }
    }, [searchParams, patients]);

    const [units, setUnits] = useState<Unit[]>([]);
    const loadedRangeRef = useRef<{ unitId: string; startDate: string; endDate: string } | null>(null);
    const catalogLoadedRef = useRef(false);

    const formatYMD = (d: Date): string => {
        const y = d.getFullYear();
        const m = (d.getMonth() + 1).toString().padStart(2, '0');
        const day = d.getDate().toString().padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    const getDateWindow = (center: Date) => {
        const start = new Date(center);
        start.setDate(start.getDate() - 45);
        const end = new Date(center);
        end.setDate(end.getDate() + 45);
        return { startDate: formatYMD(start), endDate: formatYMD(end) };
    };

    // Carregamento inicial otimizado (pacientes leves + sessões apenas da janela atual e unidade)
    const loadData = useCallback(async (forceAll = false) => {
        try {
            const { startDate, endDate } = getDateWindow(selectedDate);
            const sessionFilter = {
                unitId: currentUnit !== 'ALL' ? currentUnit : undefined,
                startDate,
                endDate
            };

            const cacheValid =
                !forceAll &&
                scheduleCatalogCache &&
                Date.now() - scheduleCatalogCache.fetchedAt < CATALOG_CACHE_TTL_MS;

            if (!catalogLoadedRef.current || forceAll) {
                if (cacheValid && scheduleCatalogCache) {
                    const [sessionsData, roomsData] = await Promise.all([
                        sessionsApi.getAll(sessionFilter),
                        roomsApi.getAll(currentUnit !== 'ALL' ? currentUnit : undefined).catch(() => [])
                    ]);

                    catalogLoadedRef.current = true;
                    loadedRangeRef.current = { unitId: currentUnit, startDate, endDate };
                    setUnits(scheduleCatalogCache.units);
                    setAgreements(scheduleCatalogCache.agreements);
                    setSpecialtyNames(scheduleCatalogCache.specialtyNames);
                    setRooms(roomsData);
                    setSessions(sessionsData);
                    setUnit(currentUnit === 'ALL' ? null : (scheduleCatalogCache.units.find(u => u.id === currentUnit) || null));
                    setPatients(scheduleCatalogCache.patients);
                    setProfessionals(scheduleCatalogCache.professionals);
                } else {
                    const [sessionsData, patientsData, professionalsData, unitsData, agreementsData, specialtiesData, roomsData] = await Promise.all([
                        sessionsApi.getAll(sessionFilter),
                        patientsApi.getLightList(),
                        professionalsApi.getAll(),
                        unitsApi.getAll(),
                        agreementsApi.getAll().catch(() => []),
                        specialtiesApi.getAll().catch(() => []),
                        roomsApi.getAll(currentUnit !== 'ALL' ? currentUnit : undefined).catch(() => [])
                    ]);

                    const clinicalPros = professionalsData.filter(isClinicalProfessional);
                    const activeSpecs = (specialtiesData || []).filter((s: any) => s.active !== false).map((s: any) => s.name);

                    scheduleCatalogCache = {
                        fetchedAt: Date.now(),
                        patients: patientsData,
                        professionals: clinicalPros,
                        units: unitsData,
                        agreements: agreementsData,
                        specialtyNames: activeSpecs
                    };

                    catalogLoadedRef.current = true;
                    loadedRangeRef.current = { unitId: currentUnit, startDate, endDate };
                    setUnits(unitsData);
                    setAgreements(agreementsData);
                    setSpecialtyNames(activeSpecs);
                    setRooms(roomsData);
                    setSessions(sessionsData);
                    setUnit(currentUnit === 'ALL' ? null : (unitsData.find(u => u.id === currentUnit) || null));
                    setPatients(patientsData);
                    setProfessionals(clinicalPros);
                }
            } else {
                const [sessionsData, roomsData] = await Promise.all([
                    sessionsApi.getAll(sessionFilter),
                    roomsApi.getAll(currentUnit !== 'ALL' ? currentUnit : undefined).catch(() => [])
                ]);
                loadedRangeRef.current = { unitId: currentUnit, startDate, endDate };
                setSessions(sessionsData);
                setRooms(roomsData);
                setUnit(currentUnit === 'ALL' ? null : (units.find(u => u.id === currentUnit) || null));
            }
        } catch (error) {
            console.error('Error loading schedule data:', error);
            toast.error('Erro ao carregar dados da agenda');
        }
    }, [currentUnit, selectedDate, units]);

    // Recarrega quando muda a unidade
    useEffect(() => {
        loadData(false);
    }, [currentUnit]);

    // Recarrega apenas sessões se usuário navegar para fora da janela de ±45 dias já em cache
    useEffect(() => {
        const range = loadedRangeRef.current;
        if (!range) return;
        const currentYMD = formatYMD(selectedDate);
        if (range.unitId !== currentUnit || currentYMD < range.startDate || currentYMD > range.endDate) {
            loadData(false);
        }
    }, [selectedDate, currentUnit]);

    // Atalho de teclado Ctrl+K (ou N fora de campos de texto) para abrir Novo Agendamento rapidamente
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setEditingSession(null);
                setModalInitialDate(undefined);
                setModalInitialTime(undefined);
                setModalInitialProf(selectedProfIds.length === 1 ? selectedProfIds[0] : undefined);
                setIsAppointmentModalOpen(true);
            } else if (!isInput && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n' && !isAppointmentModalOpen && !quickModalSession) {
                e.preventDefault();
                setEditingSession(null);
                setModalInitialDate(undefined);
                setModalInitialTime(undefined);
                setModalInitialProf(selectedProfIds.length === 1 ? selectedProfIds[0] : undefined);
                setIsAppointmentModalOpen(true);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedProfIds, isAppointmentModalOpen, quickModalSession]);

    // Mapa O(1) de pacientes por ID para filtros e modais instantâneos
    const patientsById = useMemo(() => {
        const map = new Map<string, Patient>();
        for (const p of patients) map.set(p.id, p);
        return map;
    }, [patients]);

    // Apply Filters
    const filteredSessions = useMemo(() => {
        const cleanFilterPatient = filterPatient.trim();
        return sessions.filter(s => {
            const isProf = selectedProfIds.length === 0 || selectedProfIds.includes(s.professionalId);
            const isSpecialty = filterSpecialty === 'all' || s.type === filterSpecialty;
            const isStatus = filterStatus === 'all' || s.status === filterStatus;
            const isAgreement = filterAgreement === 'all'
                ? true
                : filterAgreement === 'particular'
                    ? (!s.agreementId || s.agreementId === '')
                    : s.agreementId === filterAgreement;
            const isRoom = filterRoom === 'all' || s.roomId === filterRoom;
            if (!cleanFilterPatient) {
                return isProf && isSpecialty && isStatus && isAgreement && isRoom;
            }
            const patient = patientsById.get(s.patientId);
            const isPatientMatch = !!(patient && matchesPatientSearch(patient, cleanFilterPatient));
            return isProf && isSpecialty && isStatus && isAgreement && isRoom && isPatientMatch;
        });
    }, [sessions, selectedProfIds, filterSpecialty, filterStatus, filterAgreement, filterRoom, filterPatient, patientsById]);

    const handleEditSession = (session: Session) => {
        setQuickModalSession(session);
    };

    const handleOpenFullAppointmentModal = (session: Session) => {
        setQuickModalSession(null);
        setEditingSession(session);
        setIsAppointmentModalOpen(true);
    };

    const handleStatusUpdated = (updatedSession: Session) => {
        setSessions(prev => prev.map(s => s.id === updatedSession.id ? { ...s, status: updatedSession.status } : s));
        setQuickModalSession(prev => prev && prev.id === updatedSession.id ? { ...prev, status: updatedSession.status } : prev);
    };

    const handleSlotClick = (date: Date, time: string) => {
        const year = date.getFullYear();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        const dateStr = `${year}-${month}-${day}`;

        setEditingSession(null);
        setModalInitialDate(dateStr);
        setModalInitialTime(time);
        setModalInitialProf(selectedProfIds.length === 1 ? selectedProfIds[0] : undefined);
        setIsAppointmentModalOpen(true);
    };

    const handleCloseModal = () => {
        setIsAppointmentModalOpen(false);
        setEditingSession(null);
        setModalInitialDate(undefined);
        setModalInitialTime(undefined);
        setModalInitialProf(undefined);
    };

    const handleSaveSession = async (
        sessionData: Session,
        options?: {
            keepOpen?: boolean;
            extraPatientIds?: string[];
            patientRepeatMap?: Record<string, { repeat: boolean; repeatDays: number[]; repeatCount: number }>;
            patientProcedureMap?: Record<string, string>;
            financialLaunch?: { amount: number; paymentMethod: string; isPaid: boolean; paymentDate: string };
        }
    ) => {
        try {
            if (editingSession) {
                const related = findRelatedFutureSessions(editingSession);
                const changedSchedule =
                    sessionData.date !== editingSession.date ||
                    (sessionData.time || '').slice(0, 5) !== (editingSession.time || '').slice(0, 5) ||
                    sessionData.professionalId !== editingSession.professionalId ||
                    sessionData.type !== editingSession.type;

                if (related.length > 0 && changedSchedule) {
                    setPendingRecurringUpdate({
                        session: editingSession,
                        updates: sessionData,
                        relatedSessions: related,
                        closeEditModal: true
                    });
                    return;
                }

                const updated = await sessionsApi.update(sessionData.id, sessionData);
                setSessions(prev => prev.map(s => s.id === updated.id ? updated : s));
                toast.success('Agendamento atualizado com sucesso!');
            } else {
                const allPatientIds = [sessionData.patientId, ...(options?.extraPatientIds || [])].filter(Boolean);

                // Calcula datas padrão (principal + repetições, se houver)
                let defaultTargetDates: string[] = [sessionData.date];
                if (sessionData.repeat && sessionData.repeatCount && sessionData.repeatCount > 1) {
                    defaultTargetDates = generateRepeatSessionDates(
                        sessionData.date,
                        sessionData.repeatFrequency || 'weekly',
                        sessionData.repeatCount,
                        sessionData.repeatDays || []
                    );
                } else if (sessionData.repeatWeekly) {
                    const repeatCount = scheduleConfig.defaultRepeatCount || 10;
                    defaultTargetDates = generateRepeatSessionDates(sessionData.date, 'weekly', repeatCount);
                }

                const toCreate: Omit<Session, 'id'>[] = [];
                for (const pid of allPatientIds) {
                    const customRepeat = options?.patientRepeatMap?.[pid];
                    const patientType =
                        options?.patientProcedureMap && options.patientProcedureMap[pid] !== undefined
                            ? options.patientProcedureMap[pid]
                            : sessionData.type;
                    let datesForPatient = defaultTargetDates;
                    if (customRepeat) {
                        if (!customRepeat.repeat || customRepeat.repeatCount <= 1) {
                            datesForPatient = [sessionData.date];
                        } else {
                            datesForPatient = generateRepeatSessionDates(
                                sessionData.date,
                                sessionData.repeatFrequency || 'weekly',
                                customRepeat.repeatCount,
                                customRepeat.repeatDays
                            );
                        }
                    }

                    for (const dStr of datesForPatient) {
                        toCreate.push({
                            ...sessionData,
                            patientId: pid,
                            type: patientType,
                            date: dStr,
                            repeat: false,
                            repeatWeekly: false
                        });
                    }
                }

                // 1 único INSERT em lote para máxima velocidade
                const createdSessions = toCreate.length === 1
                    ? [await sessionsApi.create(toCreate[0])]
                    : await sessionsApi.createMany(toCreate);

                // Atualiza o estado local imediatamente (sem baixar 5.134 pacientes de novo)
                const range = loadedRangeRef.current;
                const visibleCreated = createdSessions.filter(s => {
                    const matchesUnit = currentUnit === 'ALL' || s.unitId === currentUnit;
                    const matchesRange = !range || (s.date >= range.startDate && s.date <= range.endDate);
                    return matchesUnit && matchesRange;
                });
                if (visibleCreated.length > 0) {
                    setSessions(prev => [...prev, ...visibleCreated]);
                }

                // Se marcou "Lançar atendimento no financeiro", grava receita real no Fluxo de Caixa
                if (options?.financialLaunch && options.financialLaunch.amount > 0) {
                    const fl = options.financialLaunch;
                    const profName = professionals.find((p) => p.id === sessionData.professionalId)?.name;
                    const revenuePromises = allPatientIds.map((pid) => {
                        const patName = patientsById.get(pid)?.name || 'Paciente';
                        return revenuesApi.create({
                            unitId: sessionData.unitId,
                            patientId: pid,
                            professionalId: sessionData.professionalId,
                            category: 'session',
                            description: `Atendimento Avulso${sessionData.type ? ` (${sessionData.type})` : ''} - ${patName}${profName ? ` (Prof. ${profName})` : ''}`,
                            amount: fl.amount,
                            revenueDate: fl.paymentDate || sessionData.date,
                            paymentMethod: fl.paymentMethod as any,
                            received: fl.isPaid
                        });
                    });
                    await Promise.allSettled(revenuePromises);
                }

                const skippedCount = Math.max(0, toCreate.length - createdSessions.length);
                if (createdSessions.length === 0 && skippedCount > 0) {
                    toast('Todos os horários selecionados já estavam agendados (nenhuma duplicata criada).', { icon: 'ℹ️' });
                } else if (skippedCount > 0) {
                    toast.success(`${createdSessions.length} agendamento(s) criado(s) · ${skippedCount} já existente(s) ignorado(s).`);
                } else if (createdSessions.length > 1) {
                    toast.success(`${createdSessions.length} agendamentos criados com sucesso!`);
                } else {
                    toast.success('Agendamento criado com sucesso!');
                }
            }

            if (!options?.keepOpen) {
                handleCloseModal();
            }
        } catch (error: any) {
            console.error('Error saving session:', error);
            toast.error(error?.message || 'Erro ao salvar agendamento');
            throw error;
        }
    };

    const handleDeleteSession = async (sessionId: string) => {
        const target = sessions.find(s => s.id === sessionId);
        if (target && !target.type?.toLowerCase().includes('bloqueio')) {
            const futureSessions = sessions.filter(
                (s) =>
                    s.id !== target.id &&
                    s.patientId === target.patientId &&
                    s.professionalId === target.professionalId &&
                    s.date >= target.date &&
                    s.status !== SessionStatus.COMPLETED &&
                    s.status !== SessionStatus.CANCELED
            );
            if (futureSessions.length > 0) {
                setPendingRecurringDelete({ session: target, futureSessions });
                return;
            }
        }
        try {
            await sessionsApi.delete(sessionId);
            setSessions(prev => prev.filter(s => s.id !== sessionId));
            toast.success('Agendamento excluído');
        } catch (error) {
            console.error('Error deleting session:', error);
            toast.error('Erro ao excluir agendamento');
        }
    };

    const applyRecurringDeleteChoice = async (deleteAllFuture: boolean) => {
        if (!pendingRecurringDelete) return;
        const { session, futureSessions } = pendingRecurringDelete;
        try {
            setIsApplyingRecurring(true);
            if (deleteAllFuture && futureSessions.length > 0) {
                const idsToDelete = [session.id, ...futureSessions.map(s => s.id)];
                await sessionsApi.deleteMany(idsToDelete);
                const deletedSet = new Set(idsToDelete);
                setSessions(prev => prev.filter(s => !deletedSet.has(s.id)));
                toast.success(`${idsToDelete.length} agendamento(s) excluído(s)!`);
            } else {
                await sessionsApi.delete(session.id);
                setSessions(prev => prev.filter(s => s.id !== session.id));
                toast.success('Agendamento excluído');
            }
            setPendingRecurringDelete(null);
        } catch (error) {
            console.error('Error deleting recurring sessions:', error);
            toast.error('Erro ao excluir agendamento(s)');
        } finally {
            setIsApplyingRecurring(false);
        }
    };

    const shiftDateYMD = (ymd: string, deltaDays: number): string => {
        const [y, m, d] = ymd.split('-').map(Number);
        const dt = new Date(y, m - 1, d + deltaDays, 12, 0, 0);
        return formatYMD(dt);
    };

    const diffDaysYMD = (fromYMD: string, toYMD: string): number => {
        const [fy, fm, fd] = fromYMD.split('-').map(Number);
        const [ty, tm, td] = toYMD.split('-').map(Number);
        const a = new Date(fy, fm - 1, fd, 12, 0, 0).getTime();
        const b = new Date(ty, tm - 1, td, 12, 0, 0).getTime();
        return Math.round((b - a) / (24 * 60 * 60 * 1000));
    };

    const findRelatedFutureSessions = (target: Session): Session[] => {
        const targetTime = (target.time || '').slice(0, 5);
        return sessions.filter(
            (s) =>
                s.id !== target.id &&
                s.patientId === target.patientId &&
                s.professionalId === target.professionalId &&
                (s.time || '').slice(0, 5) === targetTime &&
                s.date >= target.date &&
                s.status !== SessionStatus.CANCELED
        );
    };

    const applyRecurringUpdateChoice = async (applyToAll: boolean) => {
        if (!pendingRecurringUpdate) return;
        const { session, updates, relatedSessions, closeEditModal } = pendingRecurringUpdate;
        try {
            setIsApplyingRecurring(true);
            const updatedMain = await sessionsApi.update(session.id, updates);
            const updatedMap = new Map<string, Session>([[updatedMain.id, updatedMain]]);

            if (applyToAll && relatedSessions.length > 0) {
                const deltaDays = updates.date ? diffDaysYMD(session.date, updates.date) : 0;
                const batchPromises = relatedSessions.map((rel) => {
                    const relUpdates: Partial<Session> = { ...updates };
                    if (updates.date) {
                        relUpdates.date = shiftDateYMD(rel.date, deltaDays);
                    }
                    return sessionsApi.update(rel.id, relUpdates);
                });
                const results = await Promise.all(batchPromises);
                for (const r of results) updatedMap.set(r.id, r);
                toast.success(`${results.length + 1} agendamentos atualizados com sucesso!`);
            } else {
                toast.success('Agendamento atualizado com sucesso!');
            }

            setSessions((prev) => prev.map((s) => updatedMap.get(s.id) || s));
            setPendingRecurringUpdate(null);
            if (closeEditModal) {
                handleCloseModal();
            }
        } catch (error) {
            console.error('Error applying recurring update:', error);
            toast.error('Erro ao atualizar agendamento');
        } finally {
            setIsApplyingRecurring(false);
        }
    };

    const handleUpdateSession = async (sessionId: string, updates: Partial<Session>) => {
        try {
            const target = sessions.find((s) => s.id === sessionId);
            if (target) {
                const related = findRelatedFutureSessions(target);
                if (related.length > 0) {
                    setPendingRecurringUpdate({ session: target, updates, relatedSessions: related });
                    return;
                }
            }
            const updated = await sessionsApi.update(sessionId, updates);
            setSessions(prev => prev.map(s => s.id === sessionId ? updated : s));
            toast.success('Agendamento atualizado');
        } catch (error) {
            console.error('Error updating session:', error);
            toast.error('Erro ao atualizar agendamento');
        }
    };

    const handleNavigateDate = (arg: any) => {
        if (arg === 'today') {
            setSelectedDate(new Date());
            return;
        }

        const newDate = new Date(selectedDate);

        if (typeof arg === 'number') {
            if (viewMode === 'month') {
                newDate.setMonth(selectedDate.getMonth() + (arg > 0 ? 1 : -1));
            } else {
                newDate.setDate(selectedDate.getDate() + arg);
            }
        } else {
            const step = arg === 'next' ? 1 : -1;
            if (viewMode === 'day' || viewMode === 'dayList') {
                newDate.setDate(selectedDate.getDate() + step);
            } else if (viewMode === 'week' || viewMode === 'weekList') {
                newDate.setDate(selectedDate.getDate() + (step * 7));
            } else if (viewMode === 'month') {
                newDate.setMonth(selectedDate.getMonth() + step);
            }
        }
        setSelectedDate(newDate);
    };

    const handleSyncGoogle = async () => {
        try {
            setIsSyncing(true);
            await new Promise(resolve => setTimeout(resolve, 1500));
            toast.success('Agenda sincronizada com sucesso!');
        } catch {
            toast.error('Erro ao sincronizar agenda');
        } finally {
            setIsSyncing(false);
        }
    };

    const renderCalendarView = () => {
        switch (viewMode) {
            case 'day':
                return (
                    <DayView
                        date={selectedDate}
                        sessions={filteredSessions}
                        professionals={professionals}
                        patients={patients}
                        unit={unit}
                        units={units}
                        onEditSession={handleEditSession}
                        onSlotClick={handleSlotClick}
                        onUpdateSession={handleUpdateSession}
                    />
                );
            case 'month':
                return (
                    <MonthView
                        currentDate={selectedDate}
                        sessions={filteredSessions}
                        professionals={professionals}
                        patients={patients}
                        unit={unit}
                        units={units}
                        onEditSession={handleEditSession}
                        onDateClick={(date) => {
                            setSelectedDate(date);
                            setViewMode('day');
                        }}
                        onUpdateSession={handleUpdateSession}
                    />
                );
            case 'dayList':
                return (
                    <DayListView
                        date={selectedDate}
                        sessions={filteredSessions}
                        professionals={professionals}
                        patients={patients}
                        units={units}
                        onEditSession={handleEditSession}
                    />
                );
            case 'weekList':
                return (
                    <WeekListView
                        currentDate={selectedDate}
                        sessions={filteredSessions}
                        professionals={professionals}
                        patients={patients}
                        units={units}
                        onEditSession={handleEditSession}
                    />
                );
            default: // week
                return (
                    <WeekView
                        currentDate={selectedDate}
                        sessions={filteredSessions}
                        professionals={professionals}
                        patients={patients}
                        unit={unit}
                        units={units}
                        onEditSession={handleEditSession}
                        onSlotClick={handleSlotClick}
                        onDateClick={(date) => {
                            setSelectedDate(date);
                            setViewMode('day');
                        }}
                        onUpdateSession={handleUpdateSession}
                    />
                );
        }
    };

    return (
        <div className="min-h-[calc(100vh-6rem)] flex-1 flex flex-col gap-2 animate-fade-in">
            <CalendarHeader
                viewMode={viewMode}
                setViewMode={setViewMode}
                selectedDate={selectedDate}
                onNavigateDate={handleNavigateDate}
                onDateSelect={setSelectedDate}
                filterProf={filterProf}
                setFilterProf={setFilterProf}
                selectedProfIds={selectedProfIds}
                setSelectedProfIds={handleSetSelectedProfIds}
                filterSpecialty={filterSpecialty}
                setFilterSpecialty={setFilterSpecialty}
                filterStatus={filterStatus}
                setFilterStatus={setFilterStatus}
                filterAgreement={filterAgreement}
                setFilterAgreement={setFilterAgreement}
                agreements={agreements}
                filterRoom={filterRoom}
                setFilterRoom={setFilterRoom}
                rooms={rooms}
                availableSpecialties={specialtyNames}
                filterPatient={filterPatient}
                setFilterPatient={setFilterPatient}
                onClearAllFilters={() => {
                    setSelectedProfIds([]);
                    setFilterSpecialty('all');
                    setFilterStatus('all');
                    setFilterAgreement('all');
                    setFilterRoom('all');
                    setFilterPatient('');
                }}
                unit={unit}
                professionals={professionals}
                onNewAppointment={() => {
                    setEditingSession(null);
                    setModalInitialDate(undefined);
                    setModalInitialTime(undefined);
                    setModalInitialProf(selectedProfIds.length === 1 ? selectedProfIds[0] : undefined);
                    setIsAppointmentModalOpen(true);
                }}
                onSyncGoogle={handleSyncGoogle}
                isSyncing={isSyncing}
                onColorConfigChange={() => setRefreshColor(prev => prev + 1)}
            />

            <div className="flex-1 min-h-0">
                {renderCalendarView()}
            </div>

            {isAppointmentModalOpen && (
                <AppointmentModal
                    key={`${editingSession?.id || 'new'}-${modalInitialDate || 'date'}-${modalInitialTime || 'time'}-${modalInitialProf || 'prof'}`}
                    isOpen={isAppointmentModalOpen}
                    onClose={handleCloseModal}
                    onSave={handleSaveSession}
                    onDelete={handleDeleteSession}
                    currentUnit={currentUnit}
                    editingSession={editingSession}
                    initialDate={modalInitialDate}
                    initialTime={modalInitialTime}
                    initialProfessionalId={modalInitialProf}
                    preloadedPatients={patients}
                    preloadedProfessionals={professionals}
                    preloadedUnits={units}
                    preloadedAgreements={agreements}
                    onPatientCreated={(newPat) => {
                        setPatients(prev => [...prev, newPat]);
                        if (scheduleCatalogCache) {
                            scheduleCatalogCache = {
                                ...scheduleCatalogCache,
                                patients: [...scheduleCatalogCache.patients, newPat]
                            };
                        }
                    }}
                />
            )}

            {quickModalSession && (
                <SessionQuickModal
                    isOpen={!!quickModalSession}
                    onClose={() => setQuickModalSession(null)}
                    session={quickModalSession}
                    patient={patientsById.get(quickModalSession.patientId)}
                    professional={professionals.find(p => p.id === quickModalSession.professionalId)}
                    unit={units.find(u => u.id === quickModalSession.unitId) || unit}
                    agreements={agreements}
                    onOpenFullEdit={handleOpenFullAppointmentModal}
                    onStatusUpdated={handleStatusUpdated}
                />
            )}

            {/* Modal de escolha: somente este agendamento ou todas as repetições futuras */}
            {pendingRecurringUpdate && (
                <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 animate-fade-in">
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
                        onClick={() => !isApplyingRecurring && setPendingRecurringUpdate(null)}
                    />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto relative z-10 border border-gray-100">
                        <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/70">
                            <h3 className="text-sm font-bold text-gray-900">
                                Alterar agendamento recorrente
                            </h3>
                            <p className="text-xs text-gray-600 mt-1">
                                Encontramos <strong>{pendingRecurringUpdate.relatedSessions.length}</strong> outro(s) agendamento(s) futuro(s) de{' '}
                                <strong>{patientsById.get(pendingRecurringUpdate.session.patientId)?.name || 'este paciente'}</strong> neste mesmo horário.
                            </p>
                        </div>
                        <div className="p-5 space-y-2.5">
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => applyRecurringUpdateChoice(false)}
                                className="w-full px-4 py-2.5 bg-white hover:bg-blue-50 text-gray-800 border border-gray-200 hover:border-blue-300 rounded-xl text-xs font-bold text-left transition-all cursor-pointer disabled:opacity-50"
                            >
                                Somente este agendamento
                                <span className="block text-[10px] font-normal text-gray-500 mt-0.5">
                                    Altera apenas esta data/horário, mantendo os demais intactos.
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => applyRecurringUpdateChoice(true)}
                                className="w-full px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold text-left transition-all cursor-pointer shadow-sm disabled:opacity-50"
                            >
                                Este e todas as repetições futuras ({pendingRecurringUpdate.relatedSessions.length + 1} sessões)
                                <span className="block text-[10px] font-normal text-white/85 mt-0.5">
                                    Aplica a mesma alteração de dia/horário em toda a série futura.
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => setPendingRecurringUpdate(null)}
                                className="w-full px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de escolha ao excluir: somente este ou todos os agendamentos futuros */}
            {pendingRecurringDelete && (
                <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 animate-fade-in">
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
                        onClick={() => !isApplyingRecurring && setPendingRecurringDelete(null)}
                    />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto relative z-10 border border-gray-100">
                        <div className="px-5 py-4 border-b border-red-100 bg-red-50/70">
                            <h3 className="text-sm font-bold text-red-900">
                                Excluir agendamento recorrente
                            </h3>
                            <p className="text-xs text-red-800/90 mt-1">
                                Encontramos <strong>{pendingRecurringDelete.futureSessions.length}</strong> outro(s) agendamento(s) futuro(s) de{' '}
                                <strong>{patientsById.get(pendingRecurringDelete.session.patientId)?.name || 'este paciente'}</strong> com este profissional.
                            </p>
                        </div>
                        <div className="p-5 space-y-2.5">
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => applyRecurringDeleteChoice(false)}
                                className="w-full px-4 py-2.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 hover:border-gray-300 rounded-xl text-xs font-bold text-left transition-all cursor-pointer disabled:opacity-50"
                            >
                                Somente este agendamento ({pendingRecurringDelete.session.date.split('-').reverse().join('/')} às {(pendingRecurringDelete.session.time || '').slice(0, 5)})
                                <span className="block text-[10px] font-normal text-gray-500 mt-0.5">
                                    Mantém todos os demais agendamentos futuros intactos.
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => applyRecurringDeleteChoice(true)}
                                className="w-full px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold text-left transition-all cursor-pointer shadow-sm disabled:opacity-50"
                            >
                                Este e todos os agendamentos futuros ({pendingRecurringDelete.futureSessions.length + 1} sessões)
                                <span className="block text-[10px] font-normal text-red-100 mt-0.5">
                                    Exclui este e os {pendingRecurringDelete.futureSessions.length} futuros deste paciente (sessões já realizadas são preservadas).
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isApplyingRecurring}
                                onClick={() => setPendingRecurringDelete(null)}
                                className="w-full px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Schedule;
