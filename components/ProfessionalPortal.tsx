import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    UnitId, SessionStatus, Announcement, Professional, Session, Patient, Unit,
    PlanTemplate, PatientEvaluation, PatientEvolution
} from '../types';
import {
    professionalsApi, sessionsApi, patientsApi, unitsApi, planTemplatesApi,
    evaluationsApi, evolutionsApi
} from '../src/services/api';
import {
    resolveSessionPrice as resolveSessionPriceShared,
    calculateSessionCommission as calculateSessionCommissionShared
} from '../src/utils/financialCalculations';
import {
    Calendar, DollarSign, Clock, CheckCircle, Users,
    Download, ChevronRight, FileText, FileSignature, AlertTriangle, Megaphone,
    Loader2, Plus, Activity, ClipboardList, History, X, Check
} from 'lucide-react';
import toast from 'react-hot-toast';
import CalendarHeader, { ViewMode } from './Calendar/CalendarHeader';
import DayView from './Calendar/DayView';
import WeekView from './Calendar/WeekView';
import MonthView from './Calendar/MonthView';
import DayListView from './Calendar/DayListView';
import WeekListView from './Calendar/WeekListView';
import { SessionQuickModal } from './Calendar/SessionQuickModal';
import AppointmentModal from './AppointmentModal';
import { EvolutionModal } from './EvolutionModal';
import { EvaluationModal } from './EvaluationModal';
import { AnnouncementsView } from './AnnouncementsView';
import { useAuth } from '../src/contexts/AuthContext';
import { generateRepeatSessionDates } from '../src/utils/repetition';
import { escapeHtml, sanitizeCsvCell } from '../src/utils/security';
import { matchesPatientSearch } from '../src/utils/search';

interface ProfessionalPortalProps {
    currentUnit: UnitId;
    professionalId?: string;
    announcements: Announcement[];
    defaultTab?: 'overview' | 'schedule' | 'financial' | 'announcements';
}

const getLocalTodayYMD = (): string => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDateBR = (iso?: string): string => {
    if (!iso) return '-';
    const clean = iso.split('T')[0];
    const [y, m, d] = clean.split('-');
    if (!y || !m || !d) return clean;
    return `${d}/${m}/${y}`;
};

const ProfessionalPortal: React.FC<ProfessionalPortalProps> = ({
    currentUnit,
    professionalId: propProfId,
    announcements,
    defaultTab = 'overview'
}) => {
    const { systemUser } = useAuth();
    const navigate = useNavigate();
    const activeTab = defaultTab;

    // Calendar State
    const [viewMode, setViewMode] = useState<ViewMode>('week');
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [filterSpecialty, setFilterSpecialty] = useState<string>('all');
    const [filterStatus, setFilterStatus] = useState<string>('all');
    const [filterPatient, setFilterPatient] = useState<string>('');
    const [isSyncing] = useState(false);
    const [, setRefreshColor] = useState(0);

    // Modals State
    const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
    const [editingSession, setEditingSession] = useState<Session | null>(null);
    const [modalInitialDate, setModalInitialDate] = useState<string | undefined>(undefined);
    const [modalInitialTime, setModalInitialTime] = useState<string | undefined>(undefined);
    const [quickModalSession, setQuickModalSession] = useState<Session | null>(null);

    // Clinical Modals State (Avaliação, Evolução & Histórico Clínico)
    const [evolutionTarget, setEvolutionTarget] = useState<{ patientId: string; patientName: string; sessionId?: string } | null>(null);
    const [evaluationTarget, setEvaluationTarget] = useState<{ patientId: string; patientName: string } | null>(null);
    const [clinicalHistoryPatient, setClinicalHistoryPatient] = useState<Patient | null>(null);
    const [clinicalHistoryTab, setClinicalHistoryTab] = useState<'evolutions' | 'evaluations'>('evolutions');
    const [historyEvolutions, setHistoryEvolutions] = useState<PatientEvolution[]>([]);
    const [historyEvaluations, setHistoryEvaluations] = useState<PatientEvaluation[]>([]);
    const [loadingClinicalHistory, setLoadingClinicalHistory] = useState(false);

    // Dynamic Data
    const [professional, setProfessional] = useState<Professional | null>(null);
    const [mySessions, setMySessions] = useState<Session[]>([]);
    const [patients, setPatients] = useState<Patient[]>([]);
    const [planTemplates, setPlanTemplates] = useState<PlanTemplate[]>([]);
    const [unit, setUnit] = useState<Unit | null>(null);
    const [units, setUnits] = useState<Unit[]>([]);
    const [loading, setLoading] = useState(true);
    const [notLinkedWarning, setNotLinkedWarning] = useState(false);

    // Filter Month State (Financial)
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthStr);
    const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

    const patientsById = useMemo(() => {
        const map = new Map<string, Patient>();
        patients.forEach(p => map.set(p.id, p));
        return map;
    }, [patients]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [profs, unitsData, pats, tmpls] = await Promise.all([
                professionalsApi.getAll(),
                unitsApi.getAll(),
                patientsApi.getLightList(),
                planTemplatesApi.getAll().catch(() => [])
            ]);

            setUnits(unitsData);
            setPatients(pats);
            setPlanTemplates(tmpls);

            let currentProfessional: Professional | null = null;
            if (propProfId) {
                currentProfessional = profs.find(p => p.id === propProfId) || null;
            }
            if (!currentProfessional && systemUser?.email) {
                const emailNorm = systemUser.email.toLowerCase().trim();
                currentProfessional = profs.find(p => p.email?.toLowerCase().trim() === emailNorm) || null;
            }
            if (!currentProfessional && systemUser?.name) {
                const normalizeName = (str: string) =>
                    str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
                const nameNorm = normalizeName(systemUser.name);
                currentProfessional =
                    profs.find(p => normalizeName(p.name) === nameNorm) ||
                    profs.find(p => {
                        const pNorm = normalizeName(p.name);
                        return pNorm.length >= 3 && (nameNorm.startsWith(`${pNorm} `) || pNorm.startsWith(`${nameNorm} `));
                    }) ||
                    null;
            }

            setProfessional(currentProfessional);
            setNotLinkedWarning(!currentProfessional);

            if (currentProfessional) {
                const profSessions = await sessionsApi.getAll({ professionalId: currentProfessional.id });
                setMySessions(profSessions);
            } else {
                setMySessions([]);
            }

            if (currentUnit === 'ALL') {
                setUnit(null);
            } else {
                setUnit(unitsData.find(u => u.id === currentUnit) || null);
            }
        } catch (error) {
            console.error('Error loading professional data:', error);
            toast.error('Erro ao carregar dados do profissional.');
        } finally {
            setLoading(false);
        }
    }, [currentUnit, propProfId, systemUser?.email, systemUser?.name]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    // Escopo consistente de unidade para Overview, Agenda e Financeiro
    const unitSessions = useMemo(() => {
        if (!currentUnit || currentUnit === 'ALL') return mySessions;
        return mySessions.filter(s => s.unitId === currentUnit);
    }, [mySessions, currentUnit]);

    // --- Precificação & Comissão 100% alinhada ao motor compartilhado (zero hardcodes) ---
    const resolveSessionPrice = useCallback((session: Session): number => {
        const pat = patientsById.get(session.patientId);
        return resolveSessionPriceShared({
            session,
            prof: professional || undefined,
            patient: pat,
            planTemplates
        });
    }, [patientsById, planTemplates, professional]);

    const calculateSessionCommission = useCallback((session: Session) => {
        if (!professional) {
            return { price: 0, commissionEarned: 0, rateLabel: 'Sem regra', missingCommissionRule: true };
        }
        const pat = patientsById.get(session.patientId);
        const calc = calculateSessionCommissionShared({
            session,
            prof: professional,
            patient: pat,
            planTemplates
        });
        return {
            price: calc.price,
            commissionEarned: calc.commissionEarned,
            rateLabel: calc.rateLabel,
            missingCommissionRule: calc.missingCommissionRule
        };
    }, [professional, patientsById, planTemplates]);

    // --- Calendar Actions ---
    const handleSyncGoogle = () => {
        toast('Integração com Google Calendar em configuração na VPS.', { icon: 'ℹ️' });
    };

    const handleSaveSession = async (
        sessionData: Session,
        options?: { keepOpen?: boolean; extraPatientIds?: string[] }
    ) => {
        if (!professional) {
            toast.error('Conta sem vínculo com profissional.');
            return;
        }
        try {
            const enforcedSession: Session = { ...sessionData, professionalId: professional.id };

            if (editingSession?.id || enforcedSession.id) {
                const targetId = editingSession?.id || enforcedSession.id;
                const updated = await sessionsApi.update(targetId, enforcedSession);
                setMySessions(prev => prev.map(s => s.id === updated.id ? updated : s));
                toast.success('Agendamento atualizado com sucesso!');
                setEditingSession(null);
                setIsAppointmentModalOpen(false);
                return;
            }

            const targetDates = enforcedSession.repeat && enforcedSession.repeatCount && enforcedSession.repeatCount > 1
                ? generateRepeatSessionDates(
                    enforcedSession.date,
                    enforcedSession.repeatFrequency || 'weekly',
                    enforcedSession.repeatCount,
                    enforcedSession.repeatDays || []
                )
                : [enforcedSession.date];

            const allPatientIds = [enforcedSession.patientId, ...(options?.extraPatientIds || [])].filter(Boolean);
            const payloads: Omit<Session, 'id'>[] = [];
            for (const pid of allPatientIds) {
                for (const dStr of targetDates) {
                    payloads.push({
                        ...enforcedSession,
                        patientId: pid,
                        date: dStr,
                        repeat: false,
                        repeatWeekly: false
                    });
                }
            }

            const created = await sessionsApi.createMany(payloads);
            if (created.length > 0) {
                setMySessions(prev => [...prev, ...created]);
            }
            const skippedCount = Math.max(0, payloads.length - created.length);
            if (created.length === 0 && skippedCount > 0) {
                toast('Todos os horários selecionados já estavam agendados (nenhuma duplicata criada).', { icon: 'ℹ️' });
            } else if (skippedCount > 0) {
                toast.success(`${created.length} agendamento(s) criado(s) · ${skippedCount} já existente(s) ignorado(s).`);
            } else {
                toast.success(
                    created.length > 1
                        ? `${created.length} agendamentos criados com sucesso!`
                        : 'Agendamento criado com sucesso!'
                );
            }

            if (!options?.keepOpen) {
                setIsAppointmentModalOpen(false);
                setEditingSession(null);
            }

            const [year, month, day] = enforcedSession.date.split('-').map(Number);
            if (year && month && day) {
                setSelectedDate(new Date(year, month - 1, day, 12, 0, 0));
            }
        } catch (error) {
            console.error('Error saving session:', error);
            toast.error('Erro ao salvar agendamento.');
        }
    };

    const [pendingDeleteRecurring, setPendingDeleteRecurring] = useState<{
        session: Session;
        futureSessions: Session[];
    } | null>(null);
    const [isDeletingRecurring, setIsDeletingRecurring] = useState(false);

    const handleDeleteSession = async (sessionId: string) => {
        const target = mySessions.find(s => s.id === sessionId);
        if (target && !target.type?.toLowerCase().includes('bloqueio')) {
            const futureSessions = mySessions.filter(
                (s) =>
                    s.id !== target.id &&
                    s.patientId === target.patientId &&
                    s.professionalId === target.professionalId &&
                    s.date >= target.date &&
                    s.status !== SessionStatus.COMPLETED &&
                    s.status !== SessionStatus.CANCELED
            );
            if (futureSessions.length > 0) {
                setPendingDeleteRecurring({ session: target, futureSessions });
                return;
            }
        }
        try {
            await sessionsApi.delete(sessionId);
            setMySessions(prev => prev.filter(s => s.id !== sessionId));
            setIsAppointmentModalOpen(false);
            setEditingSession(null);
            toast.success('Agendamento excluído.');
        } catch (error) {
            console.error('Error deleting session:', error);
            toast.error('Erro ao excluir agendamento.');
        }
    };

    const applyPortalRecurringDelete = async (deleteAllFuture: boolean) => {
        if (!pendingDeleteRecurring) return;
        const { session, futureSessions } = pendingDeleteRecurring;
        try {
            setIsDeletingRecurring(true);
            if (deleteAllFuture && futureSessions.length > 0) {
                const ids = [session.id, ...futureSessions.map(s => s.id)];
                await sessionsApi.deleteMany(ids);
                const delSet = new Set(ids);
                setMySessions(prev => prev.filter(s => !delSet.has(s.id)));
                toast.success(`${ids.length} agendamento(s) excluído(s).`);
            } else {
                await sessionsApi.delete(session.id);
                setMySessions(prev => prev.filter(s => s.id !== session.id));
                toast.success('Agendamento excluído.');
            }
            setPendingDeleteRecurring(null);
            setIsAppointmentModalOpen(false);
            setEditingSession(null);
        } catch (error) {
            console.error('Error deleting recurring sessions:', error);
            toast.error('Erro ao excluir agendamento(s).');
        } finally {
            setIsDeletingRecurring(false);
        }
    };

    const handleUpdateSession = async (sessionId: string, updates: Partial<Session>) => {
        try {
            const updated = await sessionsApi.update(sessionId, updates);
            setMySessions(prev => prev.map(s => s.id === sessionId ? updated : s));
            toast.success('Agendamento atualizado!');
        } catch (error) {
            console.error('Error updating session:', error);
            toast.error('Erro ao atualizar agendamento.');
        }
    };

    const handleQuickCompleteSession = async (session: Session, e: React.MouseEvent) => {
        e.stopPropagation();
        if (session.status === SessionStatus.COMPLETED) return;
        try {
            const updated = await sessionsApi.update(session.id, { status: SessionStatus.COMPLETED });
            setMySessions(prev => prev.map(s => s.id === session.id ? updated : s));
            toast.success('Sessão marcada como Realizada!');
        } catch (err) {
            console.error(err);
            toast.error('Erro ao marcar sessão como realizada.');
        }
    };

    const handleOpenClinicalHistory = async (patient: Patient) => {
        setClinicalHistoryPatient(patient);
        setClinicalHistoryTab('evolutions');
        setLoadingClinicalHistory(true);
        try {
            const [evos, evals] = await Promise.all([
                evolutionsApi.getByPatientId(patient.id),
                evaluationsApi.getByPatientId(patient.id)
            ]);
            setHistoryEvolutions(evos || []);
            setHistoryEvaluations(evals || []);
        } catch (err) {
            console.error('Erro ao carregar histórico clínico:', err);
            toast.error('Erro ao carregar histórico clínico do paciente.');
        } finally {
            setLoadingClinicalHistory(false);
        }
    };

    const handleSlotClick = (date: Date, time: string) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        setEditingSession(null);
        setModalInitialDate(`${year}-${month}-${day}`);
        setModalInitialTime(time);
        setIsAppointmentModalOpen(true);
    };

    const handleNavigateDate = (days: number) => {
        const newDate = new Date(selectedDate);
        newDate.setDate(selectedDate.getDate() + days);
        setSelectedDate(newDate);
    };

    // --- Filtered Sessions for Calendar ---
    const calendarSessions = useMemo(() => {
        return unitSessions.filter(s => {
            const isSpecialty = filterSpecialty === 'all' || s.type === filterSpecialty;
            const isStatus = filterStatus === 'all' || s.status === filterStatus;
            const patient = patientsById.get(s.patientId);
            const isPatientMatch = !filterPatient.trim() || !!(patient && matchesPatientSearch(patient, filterPatient));
            return isSpecialty && isStatus && isPatientMatch;
        });
    }, [unitSessions, filterSpecialty, filterStatus, filterPatient, patientsById]);

    // --- Overview Data (Local Time, sem canceladas/faltas nos ativos) ---
    const todayYMD = getLocalTodayYMD();

    const todaySessions = useMemo(() => {
        return unitSessions
            .filter(s => s.date === todayYMD && s.status !== SessionStatus.CANCELED)
            .sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    }, [unitSessions, todayYMD]);

    const upcomingSessions = useMemo(() => {
        return unitSessions
            .filter(s =>
                s.date &&
                s.date > todayYMD &&
                s.status !== SessionStatus.CANCELED &&
                s.status !== SessionStatus.NOSHOW
            )
            .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`))
            .slice(0, 6);
    }, [unitSessions, todayYMD]);

    // --- Financial Data (Opção A: alinhada à Folha) ---
    const monthFilteredSessions = useMemo(() => {
        return unitSessions
            .filter(s => s.date && s.date.startsWith(selectedMonth))
            .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
    }, [unitSessions, selectedMonth]);

    const financialStats = useMemo(() => {
        let confirmedEarnings = 0;
        let projectedEarnings = 0;
        let completedCount = 0;
        let pendingCount = 0;
        let noshowCount = 0;
        let canceledCount = 0;

        for (const s of monthFilteredSessions) {
            const isBillableCompleted = s.status === SessionStatus.COMPLETED || s.isLateCancellation === true;
            const isActivePending = (s.status === SessionStatus.CONFIRMED || s.status === SessionStatus.SCHEDULED) && !s.isLateCancellation;
            const calc = calculateSessionCommission(s);

            if (isBillableCompleted) {
                completedCount++;
                confirmedEarnings += calc.commissionEarned;
                projectedEarnings += calc.commissionEarned;
            } else if (isActivePending) {
                pendingCount++;
                projectedEarnings += calc.commissionEarned;
            } else if (s.status === SessionStatus.NOSHOW) {
                noshowCount++;
            } else if (s.status === SessionStatus.CANCELED) {
                canceledCount++;
            }
        }

        return {
            confirmedEarnings,
            projectedEarnings,
            completedCount,
            pendingCount,
            noshowCount,
            canceledCount,
            activeTotalCount: completedCount + pendingCount
        };
    }, [monthFilteredSessions, calculateSessionCommission]);

    const hourlyRate = professional?.hourlyRate || 0;

    // --- Exports CSV / PDF alinhados à Opção A ---
    const handleExportCSV = () => {
        if (monthFilteredSessions.length === 0) {
            toast.error('Nenhuma sessão encontrada para exportar.');
            return;
        }
        const headers = ['Data', 'Hora', 'Paciente', 'Procedimento', 'Status', 'Regra', 'Valor Repasse'];
        const rows = monthFilteredSessions.map(s => {
            const patient = patientsById.get(s.patientId);
            const isBillable = s.status === SessionStatus.COMPLETED || s.isLateCancellation === true;
            const calc = calculateSessionCommission(s);
            return [
                sanitizeCsvCell(formatDateBR(s.date)),
                sanitizeCsvCell((s.time || '').slice(0, 5)),
                sanitizeCsvCell(patient?.name || ''),
                sanitizeCsvCell(s.type),
                sanitizeCsvCell(s.isLateCancellation ? 'Cancelamento Tardio' : s.status),
                sanitizeCsvCell(calc.rateLabel),
                isBillable ? calc.commissionEarned.toFixed(2) : '0.00'
            ].join(',');
        });
        const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows].join('\n');
        const link = document.createElement('a');
        link.setAttribute('href', encodeURI(csvContent));
        link.setAttribute('download', `extrato-producao-${selectedMonth}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success('Extrato CSV exportado com sucesso!');
        setIsExportMenuOpen(false);
    };

    const handleExportPDF = () => {
        if (monthFilteredSessions.length === 0) {
            toast.error('Nenhuma sessão encontrada para exportar.');
            return;
        }

        const formattedMonth = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        const monthTitle = escapeHtml(formattedMonth.charAt(0).toUpperCase() + formattedMonth.slice(1));
        const unitName = escapeHtml(unit ? unit.name : 'Todas as Unidades');
        const profName = escapeHtml(professional?.name || systemUser?.name || 'Profissional');
        const profCrf = escapeHtml(professional?.crf || '-');
        const profSpecialty = escapeHtml(professional?.specialty || 'Fisioterapia');
        const profEmail = escapeHtml(professional?.email || systemUser?.email || '');

        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            toast.error('Por favor, permita pop-ups para gerar o PDF.');
            return;
        }
        printWindow.opener = null;

        const rowsHtml = monthFilteredSessions.map(s => {
            const patient = patientsById.get(s.patientId);
            const isBillable = s.status === SessionStatus.COMPLETED || s.isLateCancellation === true;
            const calc = calculateSessionCommission(s);
            const val = isBillable ? calc.commissionEarned.toFixed(2) : '0.00';
            const statusLabel = s.isLateCancellation ? 'Cancelamento Tardio' : s.status;
            const statusClass = isBillable
                ? 'color: #059669; font-weight: bold;'
                : (s.status === SessionStatus.NOSHOW || s.status === SessionStatus.CANCELED ? 'color: #dc2626; font-weight: bold;' : 'color: #64748b;');

            return `
                <tr>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px;">${escapeHtml(formatDateBR(s.date))}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 600;">${escapeHtml((s.time || '').slice(0, 5))}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; font-weight: 700; color: #0f172a;">${escapeHtml(patient?.name || 'Paciente sem nome')}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; color: #334155;">${escapeHtml(s.type)}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; ${statusClass}">${escapeHtml(statusLabel)}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 12px; color: #2563eb; font-weight: 700;">${escapeHtml(calc.rateLabel)}</td>
                    <td style="padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; text-align: right; font-weight: 700;">R$ ${val}</td>
                </tr>
            `;
        }).join('');

        const htmlContent = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Extrato Financeiro - ${profName} - ${monthTitle}</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');
                    body { font-family: 'Inter', sans-serif; color: #1e293b; margin: 0; padding: 32px; background: #ffffff; }
                    .header-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; }
                    .report-title { text-align: right; }
                    .report-title h1 { margin: 0; font-size: 16px; font-weight: 700; color: #0f172a; text-transform: uppercase; }
                    .report-title p { margin: 4px 0 0 0; font-size: 12px; color: #64748b; }
                    .info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 12px; padding: 16px 20px; margin-bottom: 24px; }
                    .info-label { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; margin-bottom: 2px; }
                    .info-value { font-weight: 700; color: #0f172a; font-size: 13px; }
                    .summary-cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
                    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; background: #ffffff; }
                    .card-label { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; }
                    .card-val { font-size: 18px; font-weight: 800; margin-top: 4px; color: #0f172a; }
                    .card-val.green { color: #059669; }
                    .card-val.blue { color: #2563eb; }
                    table { width: 100%; border-collapse: collapse; margin-bottom: 32px; }
                    th { background: #f1f5f9; padding: 10px 12px; text-align: left; font-size: 11px; font-weight: 700; color: #475569; text-transform: uppercase; border-bottom: 2px solid #cbd5e1; }
                    .footer-signatures { display: grid; grid-template-columns: repeat(2, 1fr); gap: 40px; margin-top: 48px; padding-top: 24px; }
                    .sig-line { border-top: 1px solid #94a3b8; text-align: center; padding-top: 8px; font-size: 12px; font-weight: 600; color: #334155; }
                    @media print { body { padding: 0; } @page { margin: 1.5cm; } }
                </style>
            </head>
            <body>
                <div class="header-bar">
                    <div><img src="${window.location.origin}/logo.png" alt="FisioStar" style="height: 52px; object-fit: contain;" /></div>
                    <div class="report-title">
                        <h1>Extrato de Produção & Repasse</h1>
                        <p>Mês de Referência: ${monthTitle}</p>
                    </div>
                </div>
                <div class="info-grid">
                    <div><div class="info-label">Profissional</div><div class="info-value">${profName}</div></div>
                    <div><div class="info-label">Registro Profissional</div><div class="info-value">${profCrf}</div></div>
                    <div><div class="info-label">Especialidade</div><div class="info-value">${profSpecialty}</div></div>
                    <div><div class="info-label">Unidade</div><div class="info-value">${unitName}</div></div>
                    <div><div class="info-label">E-mail</div><div class="info-value">${profEmail || '-'}</div></div>
                    <div><div class="info-label">Regime</div><div class="info-value">${escapeHtml((professional?.contractType || 'pj').toUpperCase())}</div></div>
                </div>
                <div class="summary-cards">
                    <div class="card"><div class="card-label">Realizadas</div><div class="card-val">${financialStats.completedCount}</div></div>
                    <div class="card"><div class="card-label">Ativos no Mês</div><div class="card-val">${financialStats.activeTotalCount}</div></div>
                    <div class="card"><div class="card-label">Repasse Confirmado</div><div class="card-val green">R$ ${financialStats.confirmedEarnings.toFixed(2)}</div></div>
                    <div class="card"><div class="card-label">Repasse Projetado</div><div class="card-val blue">R$ ${financialStats.projectedEarnings.toFixed(2)}</div></div>
                </div>
                <table>
                    <thead>
                        <tr><th>Data</th><th>Hora</th><th>Paciente</th><th>Procedimento</th><th>Status</th><th>Regra</th><th style="text-align: right;">Repasse</th></tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
                <div class="footer-signatures">
                    <div class="sig-line">${profName}<br><span style="font-size:10px;color:#64748b;font-weight:400;">Assinatura do Profissional</span></div>
                    <div class="sig-line">FisioStar Gestão Clínica<br><span style="font-size:10px;color:#64748b;font-weight:400;">Visto da Administração</span></div>
                </div>
                <script>window.onload = function() { window.print(); };</script>
            </body>
            </html>
        `;
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        setIsExportMenuOpen(false);
    };

    const myAnnouncements = useMemo(
        () => announcements.filter(a => a.targetRole === 'all' || a.targetRole === 'professional'),
        [announcements]
    );

    if (loading && !professional && !notLinkedWarning) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            </div>
        );
    }

    if (notLinkedWarning) {
        return (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 max-w-xl mx-auto my-8 text-center space-y-2">
                <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
                <h2 className="text-base font-bold text-amber-900">Perfil clínico ainda não vinculado</h2>
                <p className="text-xs text-amber-800">
                    Sua conta (<strong>{systemUser?.email}</strong>) ainda não está associada a um cadastro na tabela de profissionais.
                    Solicite à administração para conferir o e-mail em <strong>Equipe / Financeiro</strong>.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* --- TAB CONTENT: OVERVIEW --- */}
            {activeTab === 'overview' && (
                <div className="space-y-6 animate-fade-in">
                    {/* Header de Boas-Vindas + Botão Rápido */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs">
                        <div>
                            <h1 className="text-lg sm:text-xl font-bold text-gray-900">
                                Olá, {professional?.name || systemUser?.name}
                            </h1>
                            <p className="text-xs text-gray-500 mt-0.5">
                                {professional?.specialty || 'Fisioterapia'} · {unit ? unit.name : 'Todas as Unidades'} · {formatDateBR(todayYMD)}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/meu-portal/agenda')}
                                className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                            >
                                Ver Minha Agenda
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setEditingSession(null);
                                    setModalInitialDate(undefined);
                                    setModalInitialTime(undefined);
                                    setIsAppointmentModalOpen(true);
                                }}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                                Novo Agendamento
                            </button>
                        </div>
                    </div>

                    {/* KPIs do Profissional */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
                            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl shrink-0">
                                <Calendar className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">Hoje (Ativos)</p>
                                <p className="text-2xl font-bold text-gray-900 mt-0.5">{todaySessions.length}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
                            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl shrink-0">
                                <CheckCircle className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">Realizadas / Mês</p>
                                <p className="text-2xl font-bold text-gray-900 mt-0.5">{financialStats.completedCount}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
                            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shrink-0">
                                <Users className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">Agendadas / Mês</p>
                                <p className="text-2xl font-bold text-gray-900 mt-0.5">{financialStats.pendingCount}</p>
                            </div>
                        </div>

                        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs flex items-center gap-3.5">
                            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl shrink-0">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider truncate">Faltas / Mês</p>
                                <p className="text-2xl font-bold text-gray-900 mt-0.5">{financialStats.noshowCount}</p>
                            </div>
                        </div>
                    </div>

                    {/* Avisos Recentes */}
                    {myAnnouncements.length > 0 && (
                        <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                                <Megaphone className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                    <p className="text-xs font-bold text-amber-900">{myAnnouncements[0].title}</p>
                                    <p className="text-xs text-amber-800 line-clamp-2 mt-0.5">{myAnnouncements[0].message}</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => navigate('/meu-portal/comunicados')}
                                className="px-3 py-1.5 bg-white border border-amber-200 text-amber-800 hover:bg-amber-100 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
                            >
                                Ver avisos ({myAnnouncements.length})
                            </button>
                        </div>
                    )}

                    {/* Atendimentos de Hoje */}
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="p-4 sm:px-6 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm sm:text-base">
                                <Clock className="w-5 h-5 text-blue-600" />
                                Atendimentos de Hoje ({todaySessions.length})
                            </h3>
                            <span className="text-xs text-gray-400 font-medium">{formatDateBR(todayYMD)}</span>
                        </div>

                        {todaySessions.length > 0 ? (
                            <div className="divide-y divide-gray-100">
                                {todaySessions.map(session => {
                                    const patient = patientsById.get(session.patientId);
                                    const isDone = session.status === SessionStatus.COMPLETED;
                                    const isNoShow = session.status === SessionStatus.NOSHOW;
                                    return (
                                        <div
                                            key={session.id}
                                            onClick={() => setQuickModalSession(session)}
                                            className={`p-4 hover:bg-blue-50/30 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-3 cursor-pointer ${isNoShow ? 'bg-red-50/40' : ''}`}
                                        >
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <div className="bg-blue-50 text-blue-700 px-3 py-2 rounded-lg font-bold text-center min-w-[58px] text-xs sm:text-sm shrink-0">
                                                    {(session.time || '').slice(0, 5)}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <h4 className="font-bold text-gray-900 text-sm truncate">
                                                            {patient?.name || 'Paciente sem nome'}
                                                        </h4>
                                                        {isDone && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                                                                <CheckCircle className="w-3 h-3" /> Realizada
                                                            </span>
                                                        )}
                                                        {isNoShow && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                                                                <AlertTriangle className="w-3 h-3" /> Faltou
                                                            </span>
                                                        )}
                                                        {session.signed && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 px-1.5 py-0.5 rounded border border-emerald-200">
                                                                <FileSignature className="w-3 h-3" /> Assinado
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-500 truncate mt-0.5">
                                                        {session.type || 'Atendimento'}
                                                        {patient?.plan ? ` · Plano: ${patient.plan.name} (${patient.plan.remainingSessions}/${patient.plan.totalSessions} rest.)` : ''}
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Ações rápidas clínicas e de baixa */}
                                            <div className="flex flex-wrap items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                                                {!isDone && !isNoShow && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => handleQuickCompleteSession(session, e)}
                                                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                                        title="Marcar sessão como Realizada"
                                                    >
                                                        <Check className="w-3.5 h-3.5" /> Realizada
                                                    </button>
                                                )}
                                                {patient && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEvolutionTarget({ patientId: patient.id, patientName: patient.name, sessionId: session.id })}
                                                            className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                                            title="Registrar Evolução Diária"
                                                        >
                                                            <Activity className="w-3.5 h-3.5" /> Evolução
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEvaluationTarget({ patientId: patient.id, patientName: patient.name })}
                                                            className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                                            title="Registrar Avaliação Clínica"
                                                        >
                                                            <ClipboardList className="w-3.5 h-3.5" /> Avaliação
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenClinicalHistory(patient)}
                                                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer"
                                                            title="Ver Histórico Clínico"
                                                        >
                                                            <History className="w-3.5 h-3.5" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="p-8 text-center text-gray-400 text-sm">
                                Nenhum atendimento agendado para hoje.
                            </div>
                        )}
                    </div>

                    {/* Próximos Dias */}
                    <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="p-4 sm:px-6 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm sm:text-base">
                                <Calendar className="w-5 h-5 text-indigo-600" />
                                Próximos Atendimentos
                            </h3>
                        </div>

                        {upcomingSessions.length > 0 ? (
                            <div className="divide-y divide-gray-100">
                                {upcomingSessions.map(session => {
                                    const patient = patientsById.get(session.patientId);
                                    return (
                                        <div
                                            key={session.id}
                                            onClick={() => setQuickModalSession(session)}
                                            className="p-4 hover:bg-gray-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                                        >
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                                <div className="bg-indigo-50 text-indigo-700 px-3 py-1.5 rounded-lg font-bold text-center min-w-[82px] text-xs shrink-0">
                                                    <div>{formatDateBR(session.date).slice(0, 5)}</div>
                                                    <div className="text-[11px] font-semibold">{(session.time || '').slice(0, 5)}</div>
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <h4 className="font-bold text-gray-900 text-sm truncate">
                                                        {patient?.name || 'Paciente sem nome'}
                                                    </h4>
                                                    <p className="text-xs text-gray-500 truncate">
                                                        {session.type || 'Atendimento'} · {session.status}
                                                    </p>
                                                </div>
                                            </div>
                                            <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="p-8 text-center text-gray-400 text-sm">
                                Sem atendimentos futuros agendados.
                            </div>
                        )}

                        <button
                            type="button"
                            onClick={() => navigate('/meu-portal/agenda')}
                            className="w-full py-3.5 text-sm text-primary font-bold hover:bg-primary/5 transition-colors border-t border-gray-100 cursor-pointer"
                        >
                            Ver Agenda Completa
                        </button>
                    </div>
                </div>
            )}

            {/* --- TAB CONTENT: SCHEDULE --- */}
            {activeTab === 'schedule' && (
                <div className="space-y-4 animate-fade-in min-h-[calc(100vh-6rem)] flex-1 flex flex-col">
                    <CalendarHeader
                        viewMode={viewMode}
                        setViewMode={setViewMode}
                        selectedDate={selectedDate}
                        onNavigateDate={handleNavigateDate}
                        onDateSelect={setSelectedDate}
                        filterProf={professional?.id || ''}
                        setFilterProf={() => { }}
                        filterSpecialty={filterSpecialty}
                        setFilterSpecialty={setFilterSpecialty}
                        filterStatus={filterStatus}
                        setFilterStatus={setFilterStatus}
                        filterPatient={filterPatient}
                        setFilterPatient={setFilterPatient}
                        unit={unit}
                        professionals={professional ? [professional] : []}
                        onNewAppointment={() => {
                            setEditingSession(null);
                            setModalInitialDate(undefined);
                            setModalInitialTime(undefined);
                            setIsAppointmentModalOpen(true);
                        }}
                        onSyncGoogle={handleSyncGoogle}
                        isSyncing={isSyncing}
                        hideProfessionalFilter={true}
                        onColorConfigChange={() => setRefreshColor(prev => prev + 1)}
                    />

                    <div className="flex-1 min-h-0">
                        {viewMode === 'day' ? (
                            <DayView
                                date={selectedDate}
                                sessions={calendarSessions}
                                professionals={professional ? [professional] : []}
                                patients={patients}
                                unit={unit}
                                units={units}
                                onEditSession={(sess) => setQuickModalSession(sess)}
                                onSlotClick={handleSlotClick}
                                onUpdateSession={handleUpdateSession}
                            />
                        ) : viewMode === 'month' ? (
                            <MonthView
                                currentDate={selectedDate}
                                sessions={calendarSessions}
                                professionals={professional ? [professional] : []}
                                patients={patients}
                                onEditSession={(sess) => setQuickModalSession(sess)}
                                onDateClick={(date) => {
                                    setSelectedDate(date);
                                    setViewMode('day');
                                }}
                            />
                        ) : viewMode === 'dayList' ? (
                            <DayListView
                                date={selectedDate}
                                sessions={calendarSessions}
                                professionals={professional ? [professional] : []}
                                patients={patients}
                                units={units}
                                onEditSession={(sess) => setQuickModalSession(sess)}
                            />
                        ) : viewMode === 'weekList' ? (
                            <WeekListView
                                currentDate={selectedDate}
                                sessions={calendarSessions}
                                professionals={professional ? [professional] : []}
                                patients={patients}
                                units={units}
                                onEditSession={(sess) => setQuickModalSession(sess)}
                            />
                        ) : (
                            <WeekView
                                currentDate={selectedDate}
                                sessions={calendarSessions}
                                professionals={professional ? [professional] : []}
                                patients={patients}
                                unit={unit}
                                units={units}
                                onEditSession={(sess) => setQuickModalSession(sess)}
                                onSlotClick={handleSlotClick}
                                onDateClick={(date) => {
                                    setSelectedDate(date);
                                    setViewMode('day');
                                }}
                                onUpdateSession={handleUpdateSession}
                            />
                        )}
                    </div>
                </div>
            )}

            {/* --- TAB CONTENT: FINANCIAL (Opção A — alinhada à Folha) --- */}
            {activeTab === 'financial' && (
                <div className="space-y-6 animate-fade-in">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                        <div className="flex items-center gap-3.5">
                            <div className="p-2 bg-blue-50 rounded-lg text-blue-600 shrink-0">
                                <DollarSign className="w-6 h-6" />
                            </div>
                            <div>
                                <h2 className="font-bold text-gray-900">Extrato de Produção & Repasse</h2>
                                <p className="text-xs text-gray-500">
                                    Regra da Folha ({(professional?.contractType || 'pj').toUpperCase()}) · Hora clínica ref.: R$ {hourlyRate.toFixed(2)}
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                            <select
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="bg-gray-50 border border-gray-200 text-xs sm:text-sm rounded-lg px-3 py-2 outline-none font-medium text-gray-700 hover:border-primary/50 transition-colors flex-1 sm:flex-none"
                            >
                                {(() => {
                                    const months = [];
                                    const currentDate = new Date();
                                    for (let i = 0; i < 6; i++) {
                                        const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
                                        const val = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
                                        const monthName = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
                                        months.push(
                                            <option key={val} value={val}>
                                                {monthName.charAt(0).toUpperCase() + monthName.slice(1)}
                                            </option>
                                        );
                                    }
                                    return months;
                                })()}
                            </select>
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                                    className="flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors text-xs sm:text-sm font-bold shadow-xs cursor-pointer"
                                >
                                    <Download className="w-4 h-4" /> Exportar <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExportMenuOpen ? 'rotate-90' : ''}`} />
                                </button>

                                {isExportMenuOpen && (
                                    <>
                                        <div className="fixed inset-0 z-10" onClick={() => setIsExportMenuOpen(false)} />
                                        <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl shadow-xl border border-gray-200 py-1.5 z-20 animate-in fade-in slide-in-from-top-1 duration-150">
                                            <div className="px-3 py-1.5 border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                                                Formato de Exportação
                                            </div>
                                            <button
                                                type="button"
                                                onClick={handleExportPDF}
                                                className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-blue-50 text-gray-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                                            >
                                                <FileText className="w-4 h-4 text-blue-600" /> Exportar em PDF (Relatório)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleExportCSV}
                                                className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-emerald-50 text-gray-800 flex items-center gap-2.5 transition-colors cursor-pointer"
                                            >
                                                <Download className="w-4 h-4 text-emerald-600" /> Exportar em CSV / Excel
                                            </button>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs">
                            <p className="text-sm text-gray-500 mb-1">Repasse Confirmado (Mês)</p>
                            <h3 className="text-3xl font-bold text-emerald-600">
                                R$ {financialStats.confirmedEarnings.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </h3>
                            <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between text-sm">
                                <span className="text-gray-500">Sessões Realizadas / Cobráveis</span>
                                <span className="font-bold text-gray-900">{financialStats.completedCount}</span>
                            </div>
                        </div>
                        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-xs">
                            <p className="text-sm text-gray-500 mb-1">Repasse Projetado (Ativos no Mês)</p>
                            <h3 className="text-3xl font-bold text-blue-600">
                                R$ {financialStats.projectedEarnings.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </h3>
                            <div className="mt-4 pt-4 border-t border-gray-100 flex justify-between text-sm">
                                <span className="text-gray-500">Sessões Ativas (exclui canceladas/faltas)</span>
                                <span className="font-bold text-gray-900">{financialStats.activeTotalCount}</span>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white rounded-xl border border-gray-200 shadow-xs overflow-hidden">
                        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                            <h3 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Detalhamento de Sessões</h3>
                            <span className="text-xs text-gray-500 font-medium">
                                {monthFilteredSessions.length} atendimento(s)
                            </span>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-white text-gray-500 font-medium border-b border-gray-100">
                                    <tr>
                                        <th className="px-4 py-3.5">Data</th>
                                        <th className="px-4 py-3.5">Hora</th>
                                        <th className="px-4 py-3.5">Paciente</th>
                                        <th className="px-4 py-3.5">Procedimento</th>
                                        <th className="px-4 py-3.5">Status</th>
                                        <th className="px-4 py-3.5 text-center">Regra</th>
                                        <th className="px-4 py-3.5 text-right">Repasse</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {monthFilteredSessions.length > 0 ? (
                                        monthFilteredSessions.map(session => {
                                            const patient = patientsById.get(session.patientId);
                                            const isBillable = session.status === SessionStatus.COMPLETED || session.isLateCancellation === true;
                                            const calc = calculateSessionCommission(session);
                                            return (
                                                <tr
                                                    key={session.id}
                                                    onClick={() => setQuickModalSession(session)}
                                                    className="hover:bg-gray-50 cursor-pointer"
                                                >
                                                    <td className="px-4 py-3.5 text-gray-600 whitespace-nowrap">
                                                        {formatDateBR(session.date)}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-semibold text-gray-700 whitespace-nowrap">
                                                        {(session.time || '').slice(0, 5)}
                                                    </td>
                                                    <td className="px-4 py-3.5 font-medium text-gray-900">
                                                        {patient?.name || 'Paciente sem nome'}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-gray-600">
                                                        {session.type || '-'}
                                                    </td>
                                                    <td className="px-4 py-3.5 whitespace-nowrap">
                                                        {session.isLateCancellation ? (
                                                            <span className="inline-flex items-center gap-1 text-rose-700 text-xs font-bold bg-rose-50 px-2 py-0.5 rounded">
                                                                Cancelamento Tardio
                                                            </span>
                                                        ) : session.status === SessionStatus.COMPLETED ? (
                                                            <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-bold bg-emerald-50 px-2 py-0.5 rounded">
                                                                <CheckCircle className="w-3 h-3" /> Realizada
                                                            </span>
                                                        ) : session.status === SessionStatus.CONFIRMED ? (
                                                            <span className="inline-flex items-center gap-1 text-blue-700 text-xs font-bold bg-blue-50 px-2 py-0.5 rounded">
                                                                Confirmada
                                                            </span>
                                                        ) : session.status === SessionStatus.NOSHOW ? (
                                                            <span className="inline-flex items-center gap-1 text-red-700 text-xs font-bold bg-red-50 px-2 py-0.5 rounded">
                                                                <AlertTriangle className="w-3 h-3" /> Falta
                                                            </span>
                                                        ) : session.status === SessionStatus.CANCELED ? (
                                                            <span className="inline-flex items-center gap-1 text-amber-700 text-xs font-bold bg-amber-50 px-2 py-0.5 rounded">
                                                                Cancelada
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-gray-600 text-xs bg-gray-100 px-2 py-0.5 rounded">
                                                                <Clock className="w-3 h-3" /> Agendada
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3.5 text-center text-xs font-bold text-blue-600 whitespace-nowrap">
                                                        {calc.rateLabel}
                                                    </td>
                                                    <td className={`px-4 py-3.5 text-right font-bold whitespace-nowrap ${isBillable ? 'text-gray-900' : 'text-gray-400'}`}>
                                                        R$ {isBillable ? calc.commissionEarned.toFixed(2) : '0.00'}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    ) : (
                                        <tr>
                                            <td colSpan={7} className="px-6 py-12 text-center text-gray-400 font-medium">
                                                Nenhum atendimento encontrado para os filtros de mês e unidade selecionados.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* --- TAB CONTENT: ANNOUNCEMENTS --- */}
            {(activeTab as string) === 'announcements' && (
                <AnnouncementsView
                    announcements={announcements}
                    userRole="professional"
                    currentProfessionalId={professional?.id}
                />
            )}

            {/* --- MODAL RÁPIDO DO ATENDIMENTO --- */}
            <SessionQuickModal
                isOpen={!!quickModalSession}
                onClose={() => setQuickModalSession(null)}
                session={quickModalSession}
                patient={quickModalSession ? patientsById.get(quickModalSession.patientId) || null : null}
                professional={professional}
                unit={quickModalSession ? units.find(u => u.id === quickModalSession.unitId) || unit : unit}
                onOpenFullEdit={(sess) => {
                    setEditingSession(sess);
                    setIsAppointmentModalOpen(true);
                }}
                onStatusUpdated={(updated) => {
                    setMySessions(prev => prev.map(s => s.id === updated.id ? updated : s));
                    setQuickModalSession(updated);
                }}
                onOpenEvolution={(sess, pat) => {
                    setEvolutionTarget({
                        patientId: sess.patientId,
                        patientName: pat?.name || 'Paciente',
                        sessionId: sess.id
                    });
                }}
                onOpenEvaluation={(sess, pat) => {
                    setEvaluationTarget({
                        patientId: sess.patientId,
                        patientName: pat?.name || 'Paciente'
                    });
                }}
                onOpenClinicalHistory={(pat) => handleOpenClinicalHistory(pat)}
                hidePatientLink={true}
            />

            {/* --- MODAL DE AGENDAMENTO (NOVO / EDITAR) --- */}
            {isAppointmentModalOpen && (
                <AppointmentModal
                    isOpen={isAppointmentModalOpen}
                    onClose={() => {
                        setIsAppointmentModalOpen(false);
                        setEditingSession(null);
                        setModalInitialDate(undefined);
                        setModalInitialTime(undefined);
                    }}
                    onSave={handleSaveSession}
                    onDelete={handleDeleteSession}
                    currentUnit={currentUnit}
                    editingSession={editingSession}
                    initialDate={modalInitialDate}
                    initialTime={modalInitialTime}
                    initialProfessionalId={professional?.id}
                    preloadedPatients={patients}
                    preloadedProfessionals={professional ? [professional] : []}
                    preloadedUnits={units}
                    onPatientCreated={(newPat) => setPatients(prev => [...prev, newPat])}
                />
            )}

            {/* --- MODAL DE EVOLUÇÃO CLÍNICA --- */}
            {evolutionTarget && (
                <EvolutionModal
                    isOpen={!!evolutionTarget}
                    onClose={() => setEvolutionTarget(null)}
                    patientId={evolutionTarget.patientId}
                    patientName={evolutionTarget.patientName}
                    sessionId={evolutionTarget.sessionId}
                    professionalId={professional?.id}
                    currentUnit={currentUnit}
                    onSave={async (savedEvo) => {
                        const targetSessionId = evolutionTarget.sessionId;
                        setEvolutionTarget(null);
                        if (clinicalHistoryPatient && clinicalHistoryPatient.id === savedEvo.patientId) {
                            setHistoryEvolutions(prev => [savedEvo, ...prev]);
                        }
                        // Se vinculada a uma sessão ainda não Realizada, marca automaticamente como Realizada
                        if (targetSessionId) {
                            const sess = mySessions.find(s => s.id === targetSessionId);
                            if (sess && sess.status !== SessionStatus.COMPLETED) {
                                try {
                                    const updated = await sessionsApi.update(targetSessionId, { status: SessionStatus.COMPLETED });
                                    setMySessions(prev => prev.map(s => s.id === targetSessionId ? updated : s));
                                    toast.success('Evolução salva e sessão marcada como Realizada!');
                                } catch (err) {
                                    console.warn('Não foi possível atualizar status da sessão automaticamente:', err);
                                }
                            }
                        }
                    }}
                />
            )}

            {/* --- MODAL DE AVALIAÇÃO CLÍNICA --- */}
            {evaluationTarget && (
                <EvaluationModal
                    isOpen={!!evaluationTarget}
                    onClose={() => setEvaluationTarget(null)}
                    patientId={evaluationTarget.patientId}
                    patientName={evaluationTarget.patientName}
                    professionalId={professional?.id}
                    currentUnit={currentUnit}
                    onSave={(savedEval) => {
                        setEvaluationTarget(null);
                        if (clinicalHistoryPatient && clinicalHistoryPatient.id === savedEval.patientId) {
                            setHistoryEvaluations(prev => [savedEval, ...prev]);
                        }
                    }}
                />
            )}

            {/* --- MODAL DE HISTÓRICO CLÍNICO (SOMENTE LEITURA PARA O PROFISSIONAL) --- */}
            {clinicalHistoryPatient && (
                <div className="fixed inset-0 z-[85] flex items-center justify-center p-4">
                    <div
                        className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs"
                        onClick={() => setClinicalHistoryPatient(null)}
                    />
                    <div className="relative z-10 bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-fade-in">
                        <div className="p-4 sm:p-5 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
                            <div className="min-w-0">
                                <h3 className="font-bold text-slate-900 text-base truncate flex items-center gap-2">
                                    <History className="w-5 h-5 text-blue-600 shrink-0" />
                                    Histórico Clínico — {clinicalHistoryPatient.name}
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Avaliações e evoluções anteriores para continuidade do tratamento
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setClinicalHistoryPatient(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="px-5 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setClinicalHistoryTab('evolutions')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                        clinicalHistoryTab === 'evolutions'
                                            ? 'bg-teal-600 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    Evoluções ({historyEvolutions.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setClinicalHistoryTab('evaluations')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                        clinicalHistoryTab === 'evaluations'
                                            ? 'bg-indigo-600 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    Avaliações ({historyEvaluations.length})
                                </button>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => setEvolutionTarget({ patientId: clinicalHistoryPatient.id, patientName: clinicalHistoryPatient.name })}
                                    className="px-2.5 py-1.5 bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200 rounded-lg text-xs font-bold cursor-pointer"
                                >
                                    + Evolução
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEvaluationTarget({ patientId: clinicalHistoryPatient.id, patientName: clinicalHistoryPatient.name })}
                                    className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold cursor-pointer"
                                >
                                    + Avaliação
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 space-y-3">
                            {loadingClinicalHistory ? (
                                <div className="py-12 flex justify-center">
                                    <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
                                </div>
                            ) : clinicalHistoryTab === 'evolutions' ? (
                                historyEvolutions.length > 0 ? (
                                    historyEvolutions.map(ev => (
                                        <div key={ev.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-1.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                                <span className="font-bold text-slate-900">
                                                    {formatDateBR(ev.date)} {ev.time ? `· ${ev.time.slice(0, 5)}` : ''}
                                                </span>
                                                {ev.painLevel !== undefined && (
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                                                        Dor EVA: {ev.painLevel}/10
                                                    </span>
                                                )}
                                            </div>
                                            {ev.conduct && (
                                                <p className="text-xs text-slate-700 whitespace-pre-wrap">
                                                    <strong className="text-slate-900">Conduta:</strong> {ev.conduct}
                                                </p>
                                            )}
                                            {ev.patientResponse && (
                                                <p className="text-xs text-slate-600 whitespace-pre-wrap">
                                                    <strong className="text-slate-800">Resposta:</strong> {ev.patientResponse}
                                                </p>
                                            )}
                                            {ev.nextSteps && (
                                                <p className="text-xs text-slate-600 whitespace-pre-wrap">
                                                    <strong className="text-slate-800">Próximos passos:</strong> {ev.nextSteps}
                                                </p>
                                            )}
                                        </div>
                                    ))
                                ) : (
                                    <p className="text-center text-xs text-slate-400 py-10">
                                        Nenhuma evolução clínica registrada para este paciente.
                                    </p>
                                )
                            ) : historyEvaluations.length > 0 ? (
                                historyEvaluations.map(evalItem => (
                                    <div key={evalItem.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-bold text-slate-900">
                                                {formatDateBR(evalItem.date)} · {evalItem.specialty || 'Avaliação Clínica'}
                                            </span>
                                            {evalItem.painLevel !== undefined && (
                                                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-bold text-[10px]">
                                                    Dor EVA: {evalItem.painLevel}/10
                                                </span>
                                            )}
                                        </div>
                                        {evalItem.chiefComplaint && (
                                            <p className="text-xs text-slate-700 whitespace-pre-wrap">
                                                <strong className="text-slate-900">Queixa Principal:</strong> {evalItem.chiefComplaint}
                                            </p>
                                        )}
                                        {evalItem.clinicalDiagnosis && (
                                            <p className="text-xs text-slate-700 whitespace-pre-wrap">
                                                <strong className="text-slate-900">Diagnóstico Funcional:</strong> {evalItem.clinicalDiagnosis}
                                            </p>
                                        )}
                                        {evalItem.treatmentGoals && (
                                            <p className="text-xs text-slate-600 whitespace-pre-wrap">
                                                <strong className="text-slate-800">Objetivos:</strong> {evalItem.treatmentGoals}
                                            </p>
                                        )}
                                        {evalItem.treatmentPlan && (
                                            <p className="text-xs text-slate-600 whitespace-pre-wrap">
                                                <strong className="text-slate-800">Plano de Tratamento:</strong> {evalItem.treatmentPlan}
                                            </p>
                                        )}
                                    </div>
                                ))
                            ) : (
                                <p className="text-center text-xs text-slate-400 py-10">
                                    Nenhuma avaliação clínica registrada para este paciente.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Modal de exclusão de série futura no Portal do Profissional */}
            {pendingDeleteRecurring && (
                <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 animate-fade-in">
                    <div
                        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
                        onClick={() => !isDeletingRecurring && setPendingDeleteRecurring(null)}
                    />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md relative z-10 border border-gray-100 overflow-hidden">
                        <div className="px-5 py-4 border-b border-red-100 bg-red-50/70">
                            <h3 className="text-sm font-bold text-red-900">Excluir agendamento recorrente</h3>
                            <p className="text-xs text-red-800/90 mt-1">
                                Encontramos <strong>{pendingDeleteRecurring.futureSessions.length}</strong> outro(s) agendamento(s) futuro(s) de{' '}
                                <strong>{patients.find(p => p.id === pendingDeleteRecurring.session.patientId)?.name || 'este paciente'}</strong>.
                            </p>
                        </div>
                        <div className="p-5 space-y-2.5">
                            <button
                                type="button"
                                disabled={isDeletingRecurring}
                                onClick={() => applyPortalRecurringDelete(false)}
                                className="w-full px-4 py-2.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 rounded-xl text-xs font-bold text-left cursor-pointer disabled:opacity-50"
                            >
                                Somente este agendamento ({pendingDeleteRecurring.session.date.split('-').reverse().join('/')})
                                <span className="block text-[10px] font-normal text-gray-500 mt-0.5">
                                    Mantém os demais agendamentos futuros.
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isDeletingRecurring}
                                onClick={() => applyPortalRecurringDelete(true)}
                                className="w-full px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold text-left cursor-pointer shadow-sm disabled:opacity-50"
                            >
                                Este e todos os agendamentos futuros ({pendingDeleteRecurring.futureSessions.length + 1} sessões)
                                <span className="block text-[10px] font-normal text-red-100 mt-0.5">
                                    Sessões já realizadas são preservadas.
                                </span>
                            </button>
                            <button
                                type="button"
                                disabled={isDeletingRecurring}
                                onClick={() => setPendingDeleteRecurring(null)}
                                className="w-full px-4 py-2 text-gray-500 hover:bg-gray-100 rounded-xl text-xs font-semibold cursor-pointer"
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

export default ProfessionalPortal;
