import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
    Clock, Stethoscope, Activity, ShieldCheck, CreditCard, User, 
    Printer, Phone as PhoneIcon, Edit2, Trash2, XCircle, CheckCircle, 
    UploadCloud, Camera, ChevronLeft, Plus, FileText, AlertCircle, 
    Calendar as CalendarIcon, FileSignature, Check, MapPin, Hash, Sparkles, X,
    RefreshCw, DollarSign, Save, Search, Filter, ArrowUpDown, Share2, Heart,
    Baby, Home, Download
} from 'lucide-react';
import { UnitId, Patient, SessionStatus, Professional, Session, Unit, PatientEvaluation, PatientEvolution, PatientContract, PatientDocument, PlanTemplate, PlanModalityQuota, Specialty, Agreement } from '../types';
import { patientsApi, sessionsApi, unitsApi, evaluationsApi, evolutionsApi, contractsApi, planTemplatesApi, specialtiesApi, agreementsApi, patientPlansApi, patientDocumentsApi } from '../src/services/api';
import { revenuesApi } from '../src/services/financial-api';
import { maskPhone, maskCpf, maskCep, validateCpf, formatPhone } from '../src/utils/masks';
import {
    inferWeeklyFrequency,
    calculatePlanEndDateDetailed,
    addDaysToIso,
    getLocalTodayIso,
    getPlanRenewalStatus,
    formatIsoToBr,
    WeeklyFrequencyOption
} from '../src/utils/planCalculations';
import { storageApi } from '../src/services/storage-api';
import { EvaluationModal } from './EvaluationModal';
import { EvolutionModal } from './EvolutionModal';
import { ContractModal } from './ContractModal';
import { DocumentGeneratorModal } from './DocumentGeneratorModal';
import { PatientDocumentsSection, PATIENT_DOCUMENT_CATEGORY_META } from './PatientDocumentsSection';
import { PlanTemplateCombobox } from './PlanTemplateCombobox';
import SignatureModal from './SignatureModal';
import { useAuth } from '../src/contexts/AuthContext';
import toast from 'react-hot-toast';

interface PatientDetailViewProps {
    patient: Patient;
    onClose: () => void;
    currentUnit: UnitId;
    professionals: Professional[];
    units: Unit[];
    initialTab?: 'timeline' | 'evaluations' | 'evolutions' | 'contracts' | 'financial' | 'info' | 'guardian';
    onOpenFacialScan?: (patient: Patient) => void;
    onEdit?: (patient: Patient) => void;
    onToggleStatus?: (patient: Patient) => void;
    onDelete?: (id: string) => void;
    onUpdatePatient?: (updated: Partial<Patient> & { id: string }) => void;
    onRequestConfirm?: (config: { title: string; description: string; confirmLabel?: string; variant?: 'danger' | 'warning' | 'info'; onConfirm: () => void }) => void;
}

const getWhatsappUrl = (phone?: string, text?: string) => {
    if (!phone) return '#';
    const cleanPhone = phone.replace(/\D/g, '');
    if (!cleanPhone) return '#';
    const finalPhone = cleanPhone.startsWith('55') ? cleanPhone : `55${cleanPhone}`;
    const message = text || 'Olá! Entro em contato da clínica FisioStar.';
    return `https://wa.me/${finalPhone}?text=${encodeURIComponent(message)}`;
};

export const PatientDetailView: React.FC<PatientDetailViewProps> = ({
    patient: initialPatient,
    onClose,
    currentUnit,
    professionals,
    units,
    initialTab = 'timeline',
    onOpenFacialScan,
    onEdit,
    onToggleStatus,
    onDelete,
    onUpdatePatient,
    onRequestConfirm
}) => {
    const navigate = useNavigate();
    const [patient, setPatient] = useState<Patient>(initialPatient);
    const [unitName, setUnitName] = useState('');
    const { systemUser } = useAuth();
    const [agreements, setAgreements] = useState<Agreement[]>([]);

    const handleDeleteClick = () => {
        if (!onDelete) return;
        if (onRequestConfirm) {
            onRequestConfirm({
                title: 'Excluir Paciente',
                description: `Tem certeza que deseja excluir o paciente "${patient.name}"? Todos os agendamentos, avaliações e dados clínicos vinculados serão removidos. Esta ação não pode ser desfeita.`,
                confirmLabel: 'Sim, Excluir Paciente',
                variant: 'danger',
                onConfirm: () => {
                    onDelete(patient.id);
                }
            });
        } else {
            if (window.confirm(`Tem certeza que deseja excluir o paciente "${patient.name}"? Esta ação não pode ser desfeita.`)) {
                onDelete(patient.id);
            }
        }
    };

    useEffect(() => {
        setPatient(initialPatient);
        setCurrentPhoto(initialPatient.photoUrl);
    }, [initialPatient]);

    useEffect(() => {
        if (currentUnit === 'ALL') {
            setUnitName(`Todas (Paciente: ${units.find(u => u.id === patient.unitId)?.name || 'N/A'})`);
        } else {
            unitsApi.getById(currentUnit).then(u => setUnitName(u.name)).catch(() => setUnitName('FisioStar'));
        }
        agreementsApi.getAll().then(setAgreements).catch(() => {});
    }, [currentUnit, patient.unitId, units]);

    const [activeTab, setActiveTab] = useState<'timeline' | 'evaluations' | 'evolutions' | 'contracts' | 'financial' | 'info' | 'guardian'>(initialTab);
    
    // Clinical Records State
    const [evaluations, setEvaluations] = useState<PatientEvaluation[]>([]);
    const [evolutions, setEvolutions] = useState<PatientEvolution[]>([]);
    const [contracts, setContracts] = useState<PatientContract[]>([]);
    const [patientDocuments, setPatientDocuments] = useState<PatientDocument[]>([]);
    const [planTemplates, setPlanTemplates] = useState<PlanTemplate[]>([]);
    const [specialties, setSpecialties] = useState<Specialty[]>([]);
    const [patientHistory, setPatientHistory] = useState<Session[]>([]);
    const [loadingClinical, setLoadingClinical] = useState(false);
    const [loadingHistory, setLoadingHistory] = useState(true);

    // Modals state
    const [isEvalModalOpen, setIsEvalModalOpen] = useState(false);
    const [selectedEvalToEdit, setSelectedEvalToEdit] = useState<PatientEvaluation | null>(null);
    const [isEvolModalOpen, setIsEvolModalOpen] = useState(false);
    const [selectedEvolToEdit, setSelectedEvolToEdit] = useState<PatientEvolution | null>(null);
    const [isContractModalOpen, setIsContractModalOpen] = useState(false);
    const [selectedContractToView, setSelectedContractToView] = useState<PatientContract | null>(null);
    const [isDocGenModalOpen, setIsDocGenModalOpen] = useState(false);
    const [showSignatureModal, setShowSignatureModal] = useState(false);
    const [sessionToSign, setSessionToSign] = useState<string | null>(null);

    // Modal de Vincular / Trocar Plano
    const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
    const [selectedPlanTemplateId, setSelectedPlanTemplateId] = useState<string>('');
    const [customPlanName, setCustomPlanName] = useState('');
    const [planTotalSessions, setPlanTotalSessions] = useState(0);
    const [planRemainingSessions, setPlanRemainingSessions] = useState(0);
    const [planTotalPaid, setPlanTotalPaid] = useState<number>(0);
    const [planAmountPaidNow, setPlanAmountPaidNow] = useState<number>(0);
    const [planPaymentStatus, setPlanPaymentStatus] = useState<'paid' | 'partial' | 'pending'>('paid');
    const [planUseSplitPayment, setPlanUseSplitPayment] = useState<boolean>(false);
    const [planPaymentSplits, setPlanPaymentSplits] = useState<Array<{ paymentMethod: string; amount: number }>>([
        { paymentMethod: 'dinheiro', amount: 0 },
        { paymentMethod: 'pix', amount: 0 }
    ]);
    const [abateModalPlan, setAbateModalPlan] = useState<any | null>(null);
    const [abateAmount, setAbateAmount] = useState<number>(0);
    const [abateMethod, setAbateMethod] = useState<string>('pix');
    const [abateUseSplitPayment, setAbateUseSplitPayment] = useState<boolean>(false);
    const [abatePaymentSplits, setAbatePaymentSplits] = useState<Array<{ paymentMethod: string; amount: number }>>([
        { paymentMethod: 'dinheiro', amount: 0 },
        { paymentMethod: 'pix', amount: 0 }
    ]);
    const [abateDate, setAbateDate] = useState<string>(() => getLocalTodayIso());
    const [abateNotes, setAbateNotes] = useState<string>('');
    const [savingAbate, setSavingAbate] = useState<boolean>(false);

    const formatPaymentMethodSummary = (method?: string | null, history?: any[] | null): { label: string; title?: string } => {
        const list = Array.isArray(history) ? history : [];
        const uniqueMethods = Array.from(new Set(list.map((h: any) => String(h.paymentMethod || '').toUpperCase()).filter(Boolean)));
        if ((method || '').toLowerCase() === 'misto' || uniqueMethods.length > 1) {
            const detail = list
                .map((h: any) => `${String(h.paymentMethod || '').toUpperCase()}: R$ ${Number(h.amount || 0).toFixed(2)}`)
                .join(' + ');
            return {
                label: uniqueMethods.length > 0 ? `MISTO (${uniqueMethods.join(' + ')})` : 'MISTO',
                title: detail || undefined
            };
        }
        return { label: String(method || '').toUpperCase() };
    };
    const [planPaymentMethod, setPlanPaymentMethod] = useState<string>('pix');
    const [planInstallments, setPlanInstallments] = useState<number>(1);
    const [planSplitMonthly, setPlanSplitMonthly] = useState<boolean>(false);
    const [planProfessionalId, setPlanProfessionalId] = useState<string>('');
    const [planPaymentDate, setPlanPaymentDate] = useState<string>('');
    const [planExpiryDate, setPlanExpiryDate] = useState<string>('');
    const [planExpiryExplanation, setPlanExpiryExplanation] = useState<string>('');
    const [planStartDate, setPlanStartDate] = useState<string>(() => getLocalTodayIso());
    const [planWeeklyFreq, setPlanWeeklyFreq] = useState<WeeklyFrequencyOption>('manual');
    const [planIsCombo, setPlanIsCombo] = useState<boolean>(false);
    const [planModalityQuotas, setPlanModalityQuotas] = useState<PlanModalityQuota[]>([]);
    const [savingPlan, setSavingPlan] = useState(false);
    const [extendingPlan, setExtendingPlan] = useState(false);
    const [patientPlansHistory, setPatientPlansHistory] = useState<any[]>([]);
    const [patientRevenues, setPatientRevenues] = useState<any[]>([]);

    useEffect(() => {
        if (activeTab !== 'financial' || !patient?.id) return;
        revenuesApi.getAll({ patientId: patient.id })
            .then((list) => setPatientRevenues(list.filter((r) => r.category !== 'patient_plan')))
            .catch(() => setPatientRevenues([]));
    }, [activeTab, patient?.id]);

    // Estado e Modais para Edição de Pacote Existente
    const [isEditPlanModalOpen, setIsEditPlanModalOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<any | null>(null);
    const [editPlanName, setEditPlanName] = useState('');
    const [editPlanTotalSessions, setEditPlanTotalSessions] = useState(0);
    const [editPlanRemainingSessions, setEditPlanRemainingSessions] = useState(0);
    const [editPlanPrice, setEditPlanPrice] = useState<number>(0);
    const [editPlanPaymentMethod, setEditPlanPaymentMethod] = useState('pix');
    const [editPlanInstallments, setEditPlanInstallments] = useState<number>(1);
    const [editPlanSplitMonthly, setEditPlanSplitMonthly] = useState<boolean>(false);
    const [editPlanPaymentStatus, setEditPlanPaymentStatus] = useState<'paid' | 'pending'>('paid');
    const [editPlanPaymentDate, setEditPlanPaymentDate] = useState('');
    const [editPlanExpiresAt, setEditPlanExpiresAt] = useState('');
    const [editPlanExpiryExplanation, setEditPlanExpiryExplanation] = useState('');
    const [editPlanStartDate, setEditPlanStartDate] = useState<string>(() => getLocalTodayIso());
    const [editPlanWeeklyFreq, setEditPlanWeeklyFreq] = useState<WeeklyFrequencyOption>('manual');
    const [editPlanProfessionalId, setEditPlanProfessionalId] = useState('');
    const [editPlanIsCombo, setEditPlanIsCombo] = useState<boolean>(false);
    const [editPlanModalityQuotas, setEditPlanModalityQuotas] = useState<PlanModalityQuota[]>([]);
    const [savingEditPlan, setSavingEditPlan] = useState(false);

    // Modalidades lidas exclusivamente de specialties do banco (zero array estático)
    const modalityOptions = useMemo(() => {
        return Array.from(new Set(specialties.map(s => s.name).filter(Boolean)));
    }, [specialties]);

    const syncComboTotals = (
        quotas: PlanModalityQuota[],
        setTotal: (n: number) => void,
        setRemaining: (n: number) => void
    ) => {
        const total = quotas.reduce((sum, q) => sum + Math.max(0, Number(q.totalSessions || 0)), 0);
        const remaining = quotas.reduce((sum, q) => sum + Math.max(0, Number(q.remainingSessions || 0)), 0);
        setTotal(total);
        setRemaining(remaining);
    };

    const recomputePlanExpiry = (
        startIso: string,
        total: number,
        remaining: number,
        freq: WeeklyFrequencyOption,
        setter: (val: string) => void,
        planName?: string,
        explanationSetter?: (txt: string) => void
    ) => {
        const res = calculatePlanEndDateDetailed({
            referenceDate: startIso,
            totalSessions: total,
            remainingSessions: remaining,
            weeklyFrequency: freq,
            planName
        });
        if (res.endDate) setter(res.endDate);
        if (explanationSetter) explanationSetter(res.explanation);
    };

    const handleExtendActivePlan = async (extraDays: number) => {
        const activeRow = patientPlansHistory[0];
        if (!activeRow?.id) {
            toast.error('Nenhum pacote ativo encontrado para prorrogar.');
            return;
        }
        setExtendingPlan(true);
        try {
            const todayIso = getLocalTodayIso();
            const currentExp = activeRow.expires_at ? String(activeRow.expires_at).split('T')[0] : todayIso;
            const base = currentExp < todayIso ? todayIso : currentExp;
            const nextExpiry = addDaysToIso(base, extraDays);
            await patientPlansApi.update(activeRow.id, { expiresAt: nextExpiry });

            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);
            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);
            toast.success(`Validade prorrogada em +${extraDays} dias (até ${formatIsoToBr(nextExpiry)})!`);
        } catch (err) {
            console.error('Erro ao prorrogar validade:', err);
            toast.error('Erro ao prorrogar validade do plano.');
        } finally {
            setExtendingPlan(false);
        }
    };

    const handleOpenPlanModal = (templateId?: string) => {
        const todayIso = getLocalTodayIso();
        setPlanPaymentDate(todayIso);
        setPlanStartDate(todayIso);
        setPlanProfessionalId('');
        setPlanInstallments(1);
        setPlanSplitMonthly(false);
        setPlanExpiryExplanation('');
        if (templateId) {
            const tmpl = planTemplates.find(t => t.id === templateId);
            if (tmpl) {
                setSelectedPlanTemplateId(tmpl.id);
                setCustomPlanName(tmpl.name);
                const inferredFreq = inferWeeklyFrequency(tmpl.name, tmpl.sessions);
                setPlanWeeklyFreq(inferredFreq);
                let totalSess = tmpl.sessions || 0;
                if (Array.isArray(tmpl.modalityQuotas) && tmpl.modalityQuotas.length > 0) {
                    const freshQuotas = tmpl.modalityQuotas.map(q => ({
                        modality: q.modality,
                        totalSessions: Number(q.totalSessions || 0),
                        remainingSessions: Number(q.totalSessions || 0),
                        allocatedValue: q.allocatedValue
                    }));
                    setPlanIsCombo(true);
                    setPlanModalityQuotas(freshQuotas);
                    syncComboTotals(freshQuotas, setPlanTotalSessions, setPlanRemainingSessions);
                    totalSess = freshQuotas.reduce((s, q) => s + q.totalSessions, 0);
                } else {
                    setPlanIsCombo(false);
                    setPlanModalityQuotas([]);
                    setPlanTotalSessions(totalSess);
                    setPlanRemainingSessions(totalSess);
                }
                setPlanTotalPaid(tmpl.price || 0);
                const res = calculatePlanEndDateDetailed({
                    referenceDate: todayIso,
                    totalSessions: totalSess,
                    remainingSessions: totalSess,
                    weeklyFrequency: inferredFreq,
                    planName: tmpl.name
                });
                setPlanExpiryDate(res.endDate || '');
                setPlanExpiryExplanation(res.explanation);
            }
        } else {
            // Sempre abre limpo para novo lançamento (zero valores pré-preenchidos)
            setSelectedPlanTemplateId('');
            setCustomPlanName('');
            setPlanTotalSessions(0);
            setPlanRemainingSessions(0);
            setPlanTotalPaid(0);
            setPlanAmountPaidNow(0);
            setPlanPaymentStatus('paid');
            setPlanPaymentMethod('pix');
            setPlanUseSplitPayment(false);
            setPlanPaymentSplits([
                { paymentMethod: 'dinheiro', amount: 0 },
                { paymentMethod: 'pix', amount: 0 }
            ]);
            setPlanProfessionalId('');
            setPlanWeeklyFreq('manual');
            setPlanIsCombo(false);
            setPlanModalityQuotas([]);
            setPlanExpiryDate('');
        }
        setIsPlanModalOpen(true);
    };

    const handleSelectTemplate = (templateId: string) => {
        setSelectedPlanTemplateId(templateId);
        if (templateId === 'custom' || !templateId) {
            return;
        }
        const tmpl = planTemplates.find(t => t.id === templateId);
        if (tmpl) {
            setCustomPlanName(tmpl.name);
            const inferredFreq = inferWeeklyFrequency(tmpl.name, tmpl.sessions);
            setPlanWeeklyFreq(inferredFreq);
            let totalSess = tmpl.sessions || 0;
            if (Array.isArray(tmpl.modalityQuotas) && tmpl.modalityQuotas.length > 0) {
                const freshQuotas = tmpl.modalityQuotas.map(q => ({
                    modality: q.modality,
                    totalSessions: Number(q.totalSessions || 0),
                    remainingSessions: Number(q.totalSessions || 0),
                    allocatedValue: q.allocatedValue
                }));
                setPlanIsCombo(true);
                setPlanModalityQuotas(freshQuotas);
                syncComboTotals(freshQuotas, setPlanTotalSessions, setPlanRemainingSessions);
                totalSess = freshQuotas.reduce((s, q) => s + q.totalSessions, 0);
            } else {
                setPlanIsCombo(false);
                setPlanModalityQuotas([]);
                setPlanTotalSessions(totalSess);
                setPlanRemainingSessions(totalSess);
            }
            setPlanTotalPaid(tmpl.price || 0);
            recomputePlanExpiry(
                planStartDate || getLocalTodayIso(),
                totalSess,
                totalSess,
                inferredFreq,
                setPlanExpiryDate,
                tmpl.name,
                setPlanExpiryExplanation
            );
        }
    };

    const handleSavePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!customPlanName.trim()) {
            toast.error('Informe o nome do plano');
            return;
        }
        if (!planProfessionalId) {
            toast.error('Selecione o profissional responsável pelo plano.');
            return;
        }

        let cleanedQuotas: PlanModalityQuota[] | null = null;
        let finalTotalSessions = Number(planTotalSessions);
        let finalRemainingSessions = Number(planRemainingSessions);

        if (planIsCombo) {
            cleanedQuotas = planModalityQuotas
                .filter(q => q.modality.trim() && Number(q.totalSessions) > 0)
                .map(q => ({
                    modality: q.modality.trim(),
                    totalSessions: Math.max(1, Number(q.totalSessions)),
                    remainingSessions: Math.max(0, Math.min(Number(q.totalSessions), Number(q.remainingSessions))),
                    ...(q.allocatedValue && Number(q.allocatedValue) > 0 ? { allocatedValue: Number(q.allocatedValue) } : {})
                }));
            if (cleanedQuotas.length === 0) {
                toast.error('Adicione pelo menos uma modalidade com sessões válidas no Plano Combo');
                return;
            }
            finalTotalSessions = cleanedQuotas.reduce((s, q) => s + q.totalSessions, 0);
            finalRemainingSessions = cleanedQuotas.reduce((s, q) => s + q.remainingSessions, 0);
        }

        if (finalTotalSessions < 1) {
            toast.error('O plano deve ter pelo menos 1 sessão');
            return;
        }

        setSavingPlan(true);
        try {
            const expiryDate = planExpiryDate || null;
            const totalValue = Number(planTotalPaid || 0);
            const useSplits = planUseSplitPayment && planPaymentStatus !== 'pending';
            const validSplits = useSplits
                ? planPaymentSplits
                    .filter(s => Number(s.amount || 0) > 0)
                    .map(s => ({ paymentMethod: s.paymentMethod || 'pix', amount: Number(Number(s.amount).toFixed(2)) }))
                : [];
            const splitsSum = Number(validSplits.reduce((acc, s) => acc + s.amount, 0).toFixed(2));

            if (useSplits) {
                if (validSplits.length < 2) {
                    toast.error('Informe pelo menos 2 formas de pagamento com valores maiores que R$ 0,00.');
                    setSavingPlan(false);
                    return;
                }
                if (planPaymentStatus === 'paid' && Math.abs(splitsSum - totalValue) > 0.01) {
                    toast.error(`A soma das formas (R$ ${splitsSum.toFixed(2)}) deve ser igual ao valor total do plano (R$ ${totalValue.toFixed(2)}), ou selecione "Pago Parcial".`);
                    setSavingPlan(false);
                    return;
                }
                if (planPaymentStatus === 'partial' && splitsSum >= totalValue) {
                    toast.error('No pagamento parcial, a soma paga agora deve ser menor que o valor total do plano.');
                    setSavingPlan(false);
                    return;
                }
            }

            const rawPaidNow = useSplits
                ? Math.min(totalValue, splitsSum)
                : planPaymentStatus === 'paid'
                    ? totalValue
                    : planPaymentStatus === 'partial'
                        ? Math.max(0, Math.min(totalValue, Number(planAmountPaidNow || 0)))
                        : 0;

            if (!useSplits && planPaymentStatus === 'partial' && (rawPaidNow <= 0 || rawPaidNow >= totalValue)) {
                toast.error('No pagamento parcial, informe um valor pago agora maior que R$ 0 e menor que o valor total do plano.');
                setSavingPlan(false);
                return;
            }

            const effectiveStatus: 'paid' | 'partial' | 'pending' =
                rawPaidNow <= 0 ? 'pending' : (totalValue > 0 && rawPaidNow >= totalValue - 0.009 ? 'paid' : 'partial');
            const payDate = rawPaidNow > 0 ? (planPaymentDate || getLocalTodayIso()) : null;
            const storedMethod = useSplits ? 'misto' : planPaymentMethod;
            const initialHistory = useSplits
                ? validSplits.map((s, idx) => ({
                    id: `pay-${Date.now()}-${idx}`,
                    date: payDate || getLocalTodayIso(),
                    amount: s.amount,
                    paymentMethod: s.paymentMethod,
                    notes: effectiveStatus === 'partial' ? 'Entrada / Pagamento combinado' : 'Pagamento combinado'
                }))
                : (rawPaidNow > 0
                    ? [{
                        id: `pay-${Date.now()}`,
                        date: payDate || getLocalTodayIso(),
                        amount: rawPaidNow,
                        paymentMethod: planPaymentMethod,
                        notes: effectiveStatus === 'partial' ? 'Entrada / Pagamento parcial' : 'Pagamento integral'
                    }]
                    : []);

            // 1. Criar novo registro no histórico patient_plans
            const createdPlan = await patientPlansApi.create({
                patientId: patient.id,
                name: customPlanName.trim(),
                totalSessions: finalTotalSessions,
                remainingSessions: finalRemainingSessions,
                price: totalValue,
                amountPaid: rawPaidNow,
                paymentHistory: initialHistory,
                expiresAt: expiryDate,
                paymentDate: payDate,
                paymentMethod: storedMethod,
                paymentStatus: effectiveStatus,
                professionalId: planProfessionalId || null,
                modalityQuotas: cleanedQuotas
            });

            // 2. Se houve pagamento (integral, parcial ou misto), integrar no Caixa
            const profObj = professionals.find(p => p.id === planProfessionalId);
            await revenuesApi.syncPlanRevenue({
                planId: createdPlan.id,
                patientId: patient.id,
                unitId: patient.unitId,
                professionalId: planProfessionalId || null,
                amount: rawPaidNow,
                date: payDate || getLocalTodayIso(),
                description: `${effectiveStatus === 'partial' ? 'Pacote (Parcial)' : 'Pacote'}: ${customPlanName.trim()} - Paciente: ${patient.name}${profObj ? ` (Prof. ${profObj.name})` : ''}`,
                paymentMethod: storedMethod,
                isPaid: rawPaidNow > 0,
                installments: !useSplits && planPaymentMethod === 'cartao_credito' ? planInstallments : 1,
                splitMonthly: !useSplits && planPaymentMethod === 'cartao_credito' ? planSplitMonthly : false,
                paymentSplits: useSplits ? validSplits : undefined
            });

            // 3. Recarregar paciente e histórico a partir do banco
            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);

            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);

            toast.success(
                effectiveStatus === 'partial'
                    ? `Plano lançado! Entrada R$ ${rawPaidNow.toFixed(2)} no caixa e saldo devedor R$ ${(totalValue - rawPaidNow).toFixed(2)}.`
                    : effectiveStatus === 'paid'
                        ? (useSplits ? 'Plano lançado com múltiplas formas e integrado ao Financeiro!' : 'Plano lançado e integrado ao Financeiro!')
                        : 'Plano lançado como Pendente!'
            );
            setPlanAmountPaidNow(0);
            setPlanUseSplitPayment(false);
            setIsPlanModalOpen(false);
        } catch (error: any) {
            console.error('Erro ao salvar plano:', error);
            toast.error(error?.message ? `Falha ao lançar o plano: ${error.message}` : 'Falha ao lançar o plano. Tente novamente.');
        } finally {
            setSavingPlan(false);
        }
    };

    const handleOpenAbateModal = (planRow: any) => {
        const total = Number(planRow.total_paid || 0);
        const alreadyPaid = planRow.amount_paid !== undefined && planRow.amount_paid !== null
            ? Number(planRow.amount_paid)
            : (planRow.payment_status === 'paid' ? total : 0);
        const remainingDebt = Math.max(0, Number((total - alreadyPaid).toFixed(2)));
        setAbateModalPlan(planRow);
        setAbateAmount(remainingDebt);
        setAbateMethod(planRow.payment_method === 'misto' ? 'pix' : (planRow.payment_method || 'pix'));
        setAbateUseSplitPayment(false);
        setAbatePaymentSplits([
            { paymentMethod: 'dinheiro', amount: 0 },
            { paymentMethod: 'pix', amount: 0 }
        ]);
        setAbateDate(getLocalTodayIso());
        setAbateNotes('');
    };

    const handleConfirmAbatePayment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!abateModalPlan) return;
        const total = Number(abateModalPlan.total_paid || 0);
        const alreadyPaid = abateModalPlan.amount_paid !== undefined && abateModalPlan.amount_paid !== null
            ? Number(abateModalPlan.amount_paid)
            : (abateModalPlan.payment_status === 'paid' ? total : 0);
        const currentDebt = Math.max(0, Number((total - alreadyPaid).toFixed(2)));

        const validAbateSplits = abateUseSplitPayment
            ? abatePaymentSplits
                .filter(s => Number(s.amount || 0) > 0)
                .map(s => ({ paymentMethod: s.paymentMethod || 'pix', amount: Number(Number(s.amount).toFixed(2)) }))
            : [];
        const payNow = abateUseSplitPayment
            ? Number(validAbateSplits.reduce((acc, s) => acc + s.amount, 0).toFixed(2))
            : Number(abateAmount || 0);

        if (abateUseSplitPayment && validAbateSplits.length < 2) {
            toast.error('Informe pelo menos 2 formas de pagamento com valores maiores que R$ 0,00.');
            return;
        }
        if (payNow <= 0) {
            toast.error('Informe um valor maior que R$ 0,00 para abater.');
            return;
        }
        if (payNow > currentDebt + 0.01) {
            toast.error(`O valor informado (R$ ${payNow.toFixed(2)}) excede o saldo devedor (R$ ${currentDebt.toFixed(2)}).`);
            return;
        }

        setSavingAbate(true);
        try {
            const newAmountPaid = Math.min(total, Number((alreadyPaid + payNow).toFixed(2)));
            const newRemainingDebt = Math.max(0, Number((total - newAmountPaid).toFixed(2)));
            const nextStatus: 'paid' | 'partial' = newRemainingDebt <= 0.009 ? 'paid' : 'partial';
            const existingHistory = Array.isArray(abateModalPlan.payment_history) ? abateModalPlan.payment_history : [];
            const newEntries = abateUseSplitPayment
                ? validAbateSplits.map((s, idx) => ({
                    id: `abate-${Date.now()}-${idx}`,
                    date: abateDate || getLocalTodayIso(),
                    amount: s.amount,
                    paymentMethod: s.paymentMethod,
                    notes: abateNotes.trim() || (nextStatus === 'paid' ? 'Quitação combinada' : 'Abatimento combinado')
                }))
                : [{
                    id: `abate-${Date.now()}`,
                    date: abateDate || getLocalTodayIso(),
                    amount: payNow,
                    paymentMethod: abateMethod,
                    notes: abateNotes.trim() || (nextStatus === 'paid' ? 'Quitação do saldo devedor' : 'Abatimento parcial')
                }];
            const nextHistory = [...existingHistory, ...newEntries];
            const distinctMethods = Array.from(new Set(nextHistory.map((h: any) => h.paymentMethod).filter(Boolean)));
            const nextMethod = distinctMethods.length > 1 ? 'misto' : (abateUseSplitPayment ? 'misto' : abateMethod);

            await patientPlansApi.update(abateModalPlan.id, {
                amountPaid: newAmountPaid,
                paymentHistory: nextHistory,
                paymentStatus: nextStatus,
                paymentDate: abateDate || getLocalTodayIso(),
                paymentMethod: nextMethod
            });

            const profObj = professionals.find(p => p.id === abateModalPlan.professional_id);
            for (const entry of newEntries) {
                await revenuesApi.addPlanPaymentRevenue({
                    planId: abateModalPlan.id,
                    patientId: patient.id,
                    unitId: patient.unitId,
                    professionalId: abateModalPlan.professional_id || null,
                    amount: entry.amount,
                    date: abateDate || getLocalTodayIso(),
                    description: `Abatimento (${nextStatus === 'paid' ? 'Quitação' : 'Parcial'} - ${String(entry.paymentMethod).toUpperCase()}): ${abateModalPlan.name} - Paciente: ${patient.name}${profObj ? ` (Prof. ${profObj.name})` : ''}`,
                    paymentMethod: entry.paymentMethod
                });
            }

            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);
            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);

            toast.success(
                nextStatus === 'paid'
                    ? `Saldo quitado! R$ ${payNow.toFixed(2)} lançado no caixa.`
                    : `Abatimento de R$ ${payNow.toFixed(2)} registrado! Saldo devedor restante: R$ ${newRemainingDebt.toFixed(2)}.`
            );
            setAbateModalPlan(null);
        } catch (err: any) {
            console.error('Erro ao abater saldo devedor:', err);
            toast.error(err?.message ? `Erro ao abater: ${err.message}` : 'Erro ao registrar abatimento.');
        } finally {
            setSavingAbate(false);
        }
    };

    const handleOpenEditPlan = (plan: any) => {
        setEditingPlan(plan);
        setEditPlanName(plan.name || '');
        setEditPlanTotalSessions(Number(plan.total_sessions || 0));
        setEditPlanRemainingSessions(Number(plan.remaining_sessions !== undefined ? plan.remaining_sessions : 0));
        setEditPlanPrice(Number(plan.total_paid || 0));
        setEditPlanPaymentMethod(plan.payment_method || 'pix');
        setEditPlanPaymentStatus(plan.payment_status === 'paid' ? 'paid' : 'pending');
        setEditPlanPaymentDate(plan.payment_date ? plan.payment_date.split('T')[0] : (plan.created_at ? plan.created_at.split('T')[0] : getLocalTodayIso()));
        setEditPlanStartDate(getLocalTodayIso());
        setEditPlanWeeklyFreq('manual');
        setEditPlanExpiresAt(plan.expires_at ? String(plan.expires_at).split('T')[0] : '');
        setEditPlanExpiryExplanation('');
        setEditPlanProfessionalId(plan.professional_id || '');
        if (Array.isArray(plan.modality_quotas) && plan.modality_quotas.length > 0) {
            setEditPlanIsCombo(true);
            setEditPlanModalityQuotas(plan.modality_quotas.map((q: any) => ({
                modality: q.modality || '',
                totalSessions: Number(q.totalSessions || 0),
                remainingSessions: Number(q.remainingSessions ?? q.totalSessions ?? 0),
                allocatedValue: q.allocatedValue
            })));
        } else {
            setEditPlanIsCombo(false);
            setEditPlanModalityQuotas([]);
        }
        setIsEditPlanModalOpen(true);
    };

    const handleSaveEditPlan = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editingPlan) return;
        if (!editPlanName.trim()) {
            toast.error('Informe o nome do pacote');
            return;
        }
        if (!editPlanProfessionalId) {
            toast.error('Selecione o profissional responsável pelo plano.');
            return;
        }

        let cleanedQuotas: PlanModalityQuota[] | null = null;
        let finalTotalSessions = Number(editPlanTotalSessions);
        let finalRemainingSessions = Number(editPlanRemainingSessions);

        if (editPlanIsCombo) {
            cleanedQuotas = editPlanModalityQuotas
                .filter(q => q.modality.trim() && Number(q.totalSessions) > 0)
                .map(q => ({
                    modality: q.modality.trim(),
                    totalSessions: Math.max(1, Number(q.totalSessions)),
                    remainingSessions: Math.max(0, Math.min(Number(q.totalSessions), Number(q.remainingSessions))),
                    ...(q.allocatedValue && Number(q.allocatedValue) > 0 ? { allocatedValue: Number(q.allocatedValue) } : {})
                }));
            if (cleanedQuotas.length === 0) {
                toast.error('Adicione pelo menos uma modalidade válida no Plano Combo');
                return;
            }
            finalTotalSessions = cleanedQuotas.reduce((s, q) => s + q.totalSessions, 0);
            finalRemainingSessions = cleanedQuotas.reduce((s, q) => s + q.remainingSessions, 0);
        }

        if (finalTotalSessions < 1) {
            toast.error('O plano deve ter pelo menos 1 sessão');
            return;
        }

        setSavingEditPlan(true);
        try {
            const payDate = editPlanPaymentDate || getLocalTodayIso();
            const expiry = editPlanExpiresAt || undefined;

            // 1. Atualizar registro em patient_plans
            await patientPlansApi.update(editingPlan.id, {
                name: editPlanName.trim(),
                totalSessions: finalTotalSessions,
                remainingSessions: finalRemainingSessions,
                price: Number(editPlanPrice),
                paymentMethod: editPlanPaymentMethod,
                paymentStatus: editPlanPaymentStatus,
                paymentDate: payDate,
                expiresAt: expiry,
                professionalId: editPlanProfessionalId || null,
                modalityQuotas: cleanedQuotas
            });

            // 2. Sincronizar com financeiro (receitas)
            const profObj = professionals.find(p => p.id === editPlanProfessionalId);
            await revenuesApi.syncPlanRevenue({
                planId: editingPlan.id,
                patientId: patient.id,
                unitId: patient.unitId,
                professionalId: editPlanProfessionalId || null,
                amount: Number(editPlanPrice),
                date: payDate,
                description: `Pacote: ${editPlanName.trim()} - Paciente: ${patient.name}${profObj ? ` (Prof. ${profObj.name})` : ''}`,
                paymentMethod: editPlanPaymentMethod,
                isPaid: editPlanPaymentStatus === 'paid',
                installments: editPlanPaymentMethod === 'cartao_credito' ? editPlanInstallments : 1,
                splitMonthly: editPlanPaymentMethod === 'cartao_credito' ? editPlanSplitMonthly : false
            });

            // 3. Recarregar paciente e histórico
            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);
            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);

            setIsEditPlanModalOpen(false);
            setEditingPlan(null);
            toast.success('Pacote atualizado e sincronizado com o Financeiro!');
        } catch (error) {
            console.error('Erro ao atualizar pacote:', error);
            toast.error('Falha ao atualizar o pacote');
        } finally {
            setSavingEditPlan(false);
        }
    };

    const handleDeletePlan = (plan: any) => {
        const doDelete = async () => {
            try {
                // 1. Deletar do banco (o patientPlansApi.delete já remove receita vinculada)
                await patientPlansApi.delete(plan.id);

                // 2. Recarregar histórico
                const refreshedPlans = await patientPlansApi.getByPatientId(patient.id);
                setPatientPlansHistory(refreshedPlans || []);

                // 3. Se era o plano ativo do paciente, apontar para o próximo mais recente ou limpar
                const isCurrentActivePlan = (patient.plan?.id && patient.plan.id === plan.id) ||
                    (patient.plan?.name === plan.name);

                if (isCurrentActivePlan) {
                    if (refreshedPlans && refreshedPlans.length > 0) {
                        const nextPlan = refreshedPlans[0];
                        const updatedPatient = await patientsApi.update(patient.id, {
                            plan: {
                                id: nextPlan.id,
                                name: nextPlan.name,
                                totalSessions: nextPlan.total_sessions,
                                remainingSessions: nextPlan.remaining_sessions,
                                expiresAt: nextPlan.expires_at,
                                totalPaid: nextPlan.total_paid,
                                paymentStatus: nextPlan.payment_status,
                                paymentDate: nextPlan.payment_date,
                                paymentMethod: nextPlan.payment_method,
                                professionalId: nextPlan.professional_id
                            }
                        });
                        setPatient(updatedPatient);
                        onUpdatePatient?.(updatedPatient);
                    } else {
                        // Sem outros planos restantes — recarrega paciente sem gravar 'Particular / Avulso' lixo no banco
                        const refreshedPatient = await patientsApi.getById(patient.id);
                        setPatient(refreshedPatient);
                        onUpdatePatient?.(refreshedPatient);
                    }
                }

                toast.success('Pacote excluído com sucesso!');
            } catch (error) {
                console.error('Erro ao excluir plano:', error);
                toast.error('Falha ao excluir o pacote.');
            }
        };

        if (onRequestConfirm) {
            onRequestConfirm({
                title: 'Excluir Pacote / Plano',
                description: `Tem certeza que deseja excluir o pacote "${plan.name}"? O histórico e o lançamento correspondente no Financeiro serão removidos.`,
                confirmLabel: 'Sim, Excluir Pacote',
                variant: 'danger',
                onConfirm: doDelete
            });
        } else {
            if (window.confirm(`Deseja realmente excluir o pacote "${plan.name}"? O lançamento no Financeiro será removido.`)) {
                doDelete();
            }
        }
    };

    const handleTogglePaymentStatus = async (plan: any) => {
        const isCurrentlyPaid = plan.payment_status === 'paid';
        const newStatus = isCurrentlyPaid ? 'pending' : 'paid';

        const executeToggle = async () => {
            try {
                const todayIso = new Date().toISOString().split('T')[0];
                const payDate = newStatus === 'paid' ? (plan.payment_date ? plan.payment_date.split('T')[0] : todayIso) : plan.payment_date;

                // 1. Atualizar em patient_plans
                await patientPlansApi.update(plan.id, {
                    paymentStatus: newStatus,
                    paymentDate: payDate
                });

                // 2. Sincronizar com receitas financeiras
                const profObj = professionals.find(p => p.id === plan.professional_id);
                await revenuesApi.syncPlanRevenue({
                    planId: plan.id,
                    patientId: patient.id,
                    unitId: patient.unitId,
                    professionalId: plan.professional_id || null,
                    amount: Number(plan.total_paid || 0),
                    date: payDate || todayIso,
                    description: `Pacote: ${plan.name} - Paciente: ${patient.name}${profObj ? ` (Prof. ${profObj.name})` : ''}`,
                    paymentMethod: plan.payment_method || 'pix',
                    isPaid: newStatus === 'paid'
                });

                // 3. Atualizar no paciente se for o plano ativo
                const isCurrentActivePlan = (patient.plan?.id && patient.plan.id === plan.id) ||
                    (patient.plan?.name === plan.name && patientPlansHistory[0]?.id === plan.id);

                if (isCurrentActivePlan && patient.plan) {
                    const updatedPatient = await patientsApi.update(patient.id, {
                        plan: {
                            ...patient.plan,
                            paymentStatus: newStatus,
                            paymentDate: payDate
                        }
                    });
                    setPatient(updatedPatient);
                    onUpdatePatient?.(updatedPatient);
                }

                // 4. Recarregar histórico
                const refreshedPlans = await patientPlansApi.getByPatientId(patient.id);
                setPatientPlansHistory(refreshedPlans || []);

                if (newStatus === 'paid') {
                    toast.success('Pagamento confirmado e integrado ao Financeiro!');
                } else {
                    toast.success('Status alterado para Pendente (receita removida do Financeiro).');
                }
            } catch (error) {
                console.error('Erro ao alternar status de pagamento:', error);
                toast.error('Erro ao atualizar status de pagamento');
            }
        };

        if (isCurrentlyPaid) {
            if (onRequestConfirm) {
                onRequestConfirm({
                    title: 'Alterar Status para Pendente',
                    description: `Deseja marcar o pagamento do pacote "${plan.name}" como Pendente? O recebimento financeiro será removido do caixa da clínica.`,
                    confirmLabel: 'Confirmar Pendência',
                    variant: 'warning',
                    onConfirm: executeToggle
                });
                return;
            } else if (!window.confirm(`Deseja marcar o pacote "${plan.name}" como Pendente? O recebimento será retirado do Financeiro.`)) {
                return;
            }
        }

        executeToggle();
    };

    const handleQuickAdjustSessions = async (delta: number) => {
        if (!patient.plan) return;
        const currentRemaining = patient.plan.remainingSessions !== undefined ? patient.plan.remainingSessions : 0;
        const newRemaining = Math.max(0, currentRemaining + delta);

        try {
            const activePlanId = patient.plan.id || patientPlansHistory[0]?.id;
            if (activePlanId) {
                await patientPlansApi.update(activePlanId, { remainingSessions: newRemaining });
            } else {
                await patientsApi.update(patient.id, {
                    plan: {
                        ...patient.plan,
                        remainingSessions: newRemaining
                    }
                });
            }
            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);
            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);
            toast.success(`Saldo atualizado: ${newRemaining} sessões restantes`);
        } catch (err) {
            console.error('Erro ao ajustar sessões:', err);
            toast.error('Não foi possível ajustar o saldo.');
        }
    };

    const handleQuickAdjustModalityQuota = async (quotaIdx: number, delta: number) => {
        const quotas = patient.plan?.modalityQuotas;
        const activePlanId = patient.plan?.id || patientPlansHistory[0]?.id;
        if (!quotas || !quotas[quotaIdx] || !activePlanId) return;

        const nextQuotas = quotas.map((q, idx) => {
            if (idx !== quotaIdx) return q;
            const nextRem = Math.max(0, Math.min(q.totalSessions, (q.remainingSessions ?? 0) + delta));
            return { ...q, remainingSessions: nextRem };
        });
        const totalRemaining = nextQuotas.reduce((sum, q) => sum + Math.max(0, Number(q.remainingSessions || 0)), 0);

        try {
            await patientPlansApi.update(activePlanId, {
                modalityQuotas: nextQuotas,
                remainingSessions: totalRemaining
            });
            const [updatedPatient, refreshedPlans] = await Promise.all([
                patientsApi.getById(patient.id),
                patientPlansApi.getByPatientId(patient.id)
            ]);
            setPatient(updatedPatient);
            onUpdatePatient?.(updatedPatient);
            setPatientPlansHistory(refreshedPlans || []);
            toast.success(`${nextQuotas[quotaIdx].modality}: ${nextQuotas[quotaIdx].remainingSessions} de ${nextQuotas[quotaIdx].totalSessions} restantes`);
        } catch (err) {
            console.error('Erro ao ajustar cota da modalidade:', err);
            toast.error('Não foi possível ajustar o saldo da modalidade.');
        }
    };

    // Timeline Filters State
    const [timelineCategory, setTimelineCategory] = useState<'all' | 'sessions' | 'evolutions' | 'evaluations' | 'contracts' | 'documents' | 'guardian'>('all');
    const [timelineProfessional, setTimelineProfessional] = useState<string>('all');
    const [timelinePeriod, setTimelinePeriod] = useState<'all' | 'this_month' | 'three_months'>('all');
    const [timelineSearch, setTimelineSearch] = useState('');
    const [timelineSortOrder, setTimelineSortOrder] = useState<'desc' | 'asc'>('desc');

    // Modo de Edição de Dados Pessoais
    const [isEditingInfo, setIsEditingInfo] = useState(false);
    const [savingInfo, setSavingInfo] = useState(false);

    // Form State (Personal Info)
    const [editName, setEditName] = useState(patient.name);
    const [editIsSocialName, setEditIsSocialName] = useState(patient.isSocialName || false);
    const [editSocialName, setEditSocialName] = useState(patient.socialName || '');
    const [editCpf, setEditCpf] = useState(patient.cpf || '');
    const [editRg, setEditRg] = useState(patient.rg || '');
    const [editCns, setEditCns] = useState(patient.cns || '');
    const [editBirthDate, setEditBirthDate] = useState(patient.birthDate || '');
    const [editMaritalStatus, setEditMaritalStatus] = useState(patient.maritalStatus || '');
    const [editGender, setEditGender] = useState(patient.gender || '');
    const [editProfession, setEditProfession] = useState(patient.profession || '');
    const [editCompanyName, setEditCompanyName] = useState(patient.companyName || '');
    const [editBriefDiagnosis, setEditBriefDiagnosis] = useState(patient.briefDiagnosis || '');

    // Form State (Contact)
    const [editPhone, setEditPhone] = useState(patient.phone || '');
    const [editLandlinePhone, setEditLandlinePhone] = useState(patient.landlinePhone || '');
    const [editEmail, setEditEmail] = useState(patient.email || '');
    const [editContactPreference, setEditContactPreference] = useState<'whatsapp' | 'email' | 'sms' | 'call'>(patient.contactPreference || 'whatsapp');
    const [editAllowReminders, setEditAllowReminders] = useState(patient.allowReminders !== undefined ? patient.allowReminders : true);

    // Form State (Insurance)
    const [editAgreementId, setEditAgreementId] = useState(patient.agreementId || '');
    const [editInsuranceCardNumber, setEditInsuranceCardNumber] = useState(patient.insuranceCardNumber || '');
    const [editInsuranceCardExpiry, setEditInsuranceCardExpiry] = useState(patient.insuranceCardExpiry || '');
    const [editInsuranceCardHolder, setEditInsuranceCardHolder] = useState(patient.insuranceCardHolder || '');

    // Form State (Address)
    const [editCountry, setEditCountry] = useState(patient.country || 'Brasil');
    const [editCep, setEditCep] = useState(patient.cep || '');
    const [editState, setEditState] = useState(patient.state || 'SC');
    const [editCity, setEditCity] = useState(patient.city || '');
    const [editStreet, setEditStreet] = useState(patient.street || '');
    const [editNumber, setEditNumber] = useState(patient.number || '');
    const [editBairro, setEditBairro] = useState(patient.bairro || '');
    const [editComplement, setEditComplement] = useState(patient.complement || '');

    // Form State (Guardian / Pediatric)
    const [editHasGuardian, setEditHasGuardian] = useState(patient.hasGuardian || false);
    const [editGuardianName, setEditGuardianName] = useState(patient.guardianName || '');
    const [editGuardianRelationship, setEditGuardianRelationship] = useState(patient.guardianRelationship || 'Mãe');
    const [editGuardianCpf, setEditGuardianCpf] = useState(patient.guardianCpf || '');
    const [editGuardianPhone, setEditGuardianPhone] = useState(patient.guardianPhone || '');
    const [editGuardianEmail, setEditGuardianEmail] = useState(patient.guardianEmail || '');
    const [editHomeCareInstructions, setEditHomeCareInstructions] = useState(patient.homeCareInstructions || '');

    // Form State (Referral)
    const [editReferralSource, setEditReferralSource] = useState(patient.referralSource || '');
    const [editReferralDoctor, setEditReferralDoctor] = useState(patient.referralDoctor || '');

    // Photo Capture State
    const [showCamera, setShowCamera] = useState(false);
    const [currentPhoto, setCurrentPhoto] = useState<string | undefined>(patient.photoUrl);
    const videoRef = useRef<HTMLVideoElement>(null);

    // Keep all personal info states in sync when initialPatient changes
    useEffect(() => {
        setPatient(initialPatient);
        setCurrentPhoto(initialPatient.photoUrl);
        setEditName(initialPatient.name);
        setEditIsSocialName(initialPatient.isSocialName || false);
        setEditSocialName(initialPatient.socialName || '');
        setEditCpf(initialPatient.cpf || '');
        setEditRg(initialPatient.rg || '');
        setEditCns(initialPatient.cns || '');
        setEditBirthDate(initialPatient.birthDate || '');
        setEditMaritalStatus(initialPatient.maritalStatus || '');
        setEditGender(initialPatient.gender || '');
        setEditProfession(initialPatient.profession || '');
        setEditCompanyName(initialPatient.companyName || '');
        setEditBriefDiagnosis(initialPatient.briefDiagnosis || '');
        setEditPhone(initialPatient.phone || '');
        setEditLandlinePhone(initialPatient.landlinePhone || '');
        setEditEmail(initialPatient.email || '');
        setEditContactPreference(initialPatient.contactPreference || 'whatsapp');
        setEditAllowReminders(initialPatient.allowReminders !== undefined ? initialPatient.allowReminders : true);
        setEditAgreementId(initialPatient.agreementId || '');
        setEditInsuranceCardNumber(initialPatient.insuranceCardNumber || '');
        setEditInsuranceCardExpiry(initialPatient.insuranceCardExpiry || '');
        setEditInsuranceCardHolder(initialPatient.insuranceCardHolder || '');
        setEditCountry(initialPatient.country || 'Brasil');
        setEditCep(initialPatient.cep || '');
        setEditState(initialPatient.state || 'SC');
        setEditCity(initialPatient.city || '');
        setEditStreet(initialPatient.street || '');
        setEditNumber(initialPatient.number || '');
        setEditBairro(initialPatient.bairro || '');
        setEditComplement(initialPatient.complement || '');
        setEditHasGuardian(initialPatient.hasGuardian || false);
        setEditGuardianName(initialPatient.guardianName || '');
        setEditGuardianRelationship(initialPatient.guardianRelationship || 'Mãe');
        setEditGuardianCpf(initialPatient.guardianCpf || '');
        setEditGuardianPhone(initialPatient.guardianPhone || '');
        setEditGuardianEmail(initialPatient.guardianEmail || '');
        setEditHomeCareInstructions(initialPatient.homeCareInstructions || '');
        setEditReferralSource(initialPatient.referralSource || '');
        setEditReferralDoctor(initialPatient.referralDoctor || '');
    }, [initialPatient]);

    const loadClinicalData = async () => {
        setLoadingClinical(true);
        try {
            const [evals, evos, conts, docs, templates, plans, specs] = await Promise.all([
                evaluationsApi.getByPatientId(patient.id),
                evolutionsApi.getByPatientId(patient.id),
                contractsApi.getByPatientId(patient.id),
                patientDocumentsApi.getByPatientId(patient.id).catch(() => []),
                planTemplatesApi.getAll(),
                patientPlansApi.getByPatientId(patient.id),
                specialtiesApi.getAll().catch(() => [])
            ]);
            setEvaluations(evals);
            setEvolutions(evos);
            setContracts(conts);
            setPatientDocuments(docs || []);
            setPlanTemplates(templates.filter(t => t.active));
            setPatientPlansHistory(plans || []);
            setSpecialties(specs || []);
        } catch (error) {
            console.error('Erro ao carregar dados clínicos:', error);
        } finally {
            setLoadingClinical(false);
        }
    };

    useEffect(() => {
        loadClinicalData();
        setLoadingHistory(true);
        sessionsApi.getAll({ patientId: patient.id }).then(sessions => {
            setPatientHistory(sessions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
        }).catch(err => {
            console.error('Error fetching sessions:', err);
        }).finally(() => {
            setLoadingHistory(false);
        });
    }, [patient.id]);

    const handleCepSearch = async (val: string) => {
        const masked = maskCep(val);
        setEditCep(masked);
        const clean = masked.replace(/\D/g, '');
        if (clean.length === 8) {
            try {
                const res = await fetch(`https://viacep.com.br/ws/${clean}/json/`);
                const data = await res.json();
                if (!data.erro) {
                    if (data.logradouro) setEditStreet(data.logradouro);
                    if (data.bairro) setEditBairro(data.bairro);
                    if (data.localidade) setEditCity(data.localidade);
                    if (data.uf) setEditState(data.uf);
                    toast.success('Endereço preenchido automaticamente!');
                }
            } catch (err) {
                console.error(err);
            }
        }
    };

    const handleSaveInfo = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!editName.trim()) {
            toast.error('Informe o nome do paciente.');
            return;
        }

        try {
            setSavingInfo(true);
            const updates: Partial<Patient> = {
                name: editName.trim(),
                isSocialName: editIsSocialName,
                socialName: editSocialName.trim() || undefined,
                cpf: editCpf.trim() || undefined,
                rg: editRg.trim() || undefined,
                cns: editCns.trim() || undefined,
                birthDate: editBirthDate || undefined,
                maritalStatus: editMaritalStatus || undefined,
                gender: editGender || undefined,
                profession: editProfession.trim() || undefined,
                companyName: editCompanyName.trim() || undefined,
                briefDiagnosis: editBriefDiagnosis.trim() || undefined,
                phone: editPhone.trim(),
                landlinePhone: editLandlinePhone.trim() || undefined,
                email: editEmail.trim() || undefined,
                contactPreference: editContactPreference,
                allowReminders: editAllowReminders,
                agreementId: editAgreementId || undefined,
                insuranceCardNumber: editInsuranceCardNumber.trim() || undefined,
                insuranceCardExpiry: editInsuranceCardExpiry || undefined,
                insuranceCardHolder: editInsuranceCardHolder.trim() || undefined,
                country: editCountry || 'Brasil',
                cep: editCep.trim() || undefined,
                state: editState || undefined,
                city: editCity.trim() || undefined,
                street: editStreet.trim() || undefined,
                number: editNumber.trim() || undefined,
                bairro: editBairro.trim() || undefined,
                complement: editComplement.trim() || undefined,
                address: editStreet ? `${editStreet}${editNumber ? ', ' + editNumber : ''}${editBairro ? ' - ' + editBairro : ''}${editCity ? ', ' + editCity : ''}` : undefined,
                hasGuardian: editHasGuardian,
                guardianName: editGuardianName.trim() || undefined,
                guardianRelationship: editGuardianRelationship || undefined,
                guardianCpf: editGuardianCpf.trim() || undefined,
                guardianPhone: editGuardianPhone.trim() || undefined,
                guardianEmail: editGuardianEmail.trim() || undefined,
                homeCareInstructions: editHomeCareInstructions.trim() || undefined,
                referralSource: editReferralSource || undefined,
                referralDoctor: editReferralDoctor.trim() || undefined
            };

            const updated = await patientsApi.update(patient.id, updates);
            setPatient(updated);
            if (onUpdatePatient) onUpdatePatient({ id: patient.id, ...updates });
            toast.success('Dados cadastrais atualizados com sucesso!');
            setIsEditingInfo(false);
        } catch (error) {
            console.error('Error saving patient details:', error);
            toast.error('Erro ao salvar dados do paciente.');
        } finally {
            setSavingInfo(false);
        }
    };

    // Calculate Age
    const calculatedAge = useMemo(() => {
        if (!patient.birthDate) return null;
        const birth = new Date(patient.birthDate + 'T00:00:00');
        const today = new Date();
        let age = today.getFullYear() - birth.getFullYear();
        const m = today.getMonth() - birth.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
            age--;
        }
        return age >= 0 ? age : null;
    }, [patient.birthDate]);

    // Aggregate Timeline Events
    interface TimelineEvent {
        id: string;
        type: 'session' | 'evolution' | 'evaluation' | 'contract' | 'document' | 'guardian_note';
        date: string;
        time?: string;
        title: string;
        subtitle: string;
        professionalName?: string;
        status?: string;
        statusColor?: string;
        details?: string;
        badge?: string;
        rawObject?: any;
    }

    const timelineEvents = useMemo(() => {
        const events: TimelineEvent[] = [];

        // Sessions
        patientHistory.forEach(s => {
            const prof = professionals.find(p => p.id === s.professionalId);
            events.push({
                id: `session-${s.id}`,
                type: 'session',
                date: s.date,
                time: s.time,
                title: s.type || 'Atendimento de Fisioterapia',
                subtitle: `Fisioterapeuta: ${prof?.name || 'Não atribuído'}`,
                professionalName: prof?.name,
                status: s.status,
                details: s.notes,
                rawObject: s
            });
        });

        // Evolutions
        evolutions.forEach(ev => {
            const prof = professionals.find(p => p.id === ev.professionalId);
            events.push({
                id: `evolution-${ev.id}`,
                type: 'evolution',
                date: ev.date,
                title: 'Evolução Clínica Diária',
                subtitle: `Fisioterapeuta: ${prof?.name || 'Profissional'} • ${ev.specialty || 'Geral'}`,
                professionalName: prof?.name,
                details: ev.conduct || ev.subjective || ev.assessment,
                rawObject: ev
            });
        });

        // Evaluations
        evaluations.forEach(evalItem => {
            const prof = professionals.find(p => p.id === evalItem.professionalId);
            events.push({
                id: `evaluation-${evalItem.id}`,
                type: 'evaluation',
                date: evalItem.date,
                title: `Avaliação Clínica (${evalItem.specialty || 'Anamnese'})`,
                subtitle: `Avaliador: ${prof?.name || 'Profissional'}${evalItem.painLevel !== undefined ? ` • Dor EVA: ${evalItem.painLevel}/10` : ''}`,
                professionalName: prof?.name,
                details: `Queixa: ${evalItem.chiefComplaint}${evalItem.diagnosis ? ` | Diagnóstico: ${evalItem.diagnosis}` : ''}`,
                rawObject: evalItem
            });
        });

        // Contracts / Plans
        contracts.forEach(c => {
            events.push({
                id: `contract-${c.id}`,
                type: 'contract',
                date: c.createdAt?.split('T')[0] || new Date().toISOString().split('T')[0],
                title: `Contrato / Termo de Tratamento`,
                subtitle: `Plano: ${c.planName || 'Pacote Terapêutico'} (${c.totalSessions || 0} sessões)`,
                details: `Status: ${c.status === 'signed' ? 'Assinado digitalmente' : 'Pendente de assinatura'}`,
                rawObject: c
            });
        });

        // Atestados, Laudos & Anexos
        patientDocuments.forEach(doc => {
            const meta = PATIENT_DOCUMENT_CATEGORY_META[doc.category] || PATIENT_DOCUMENT_CATEGORY_META.outro;
            const subParts: string[] = [meta.shortLabel];
            if (doc.daysOff && doc.daysOff > 0) subParts.push(`${doc.daysOff} ${doc.daysOff === 1 ? 'dia' : 'dias'} de afastamento`);
            if (doc.validUntil) subParts.push(`Validade: ${formatIsoToBr(doc.validUntil)}`);
            if (doc.uploadedBy) subParts.push(`Anexado por ${doc.uploadedBy}`);
            events.push({
                id: `document-${doc.id}`,
                type: 'document',
                date: doc.documentDate || doc.createdAt?.split('T')[0] || getLocalTodayIso(),
                title: doc.title,
                subtitle: subParts.join(' • '),
                badge: meta.shortLabel,
                details: doc.notes || doc.fileName,
                rawObject: doc
            });
        });

        // Home Care / Pediatric Instructions
        if (patient.homeCareInstructions) {
            events.push({
                id: `guardian-instruction-${patient.id}`,
                type: 'guardian_note',
                date: patient.updatedAt ? patient.updatedAt.split('T')[0] : (patient.lastVisit || new Date().toISOString().split('T')[0]),
                title: 'Orientações Domiciliares para os Pais (Home Care)',
                subtitle: `Destinatário: ${patient.guardianName || 'Família / Responsável'}`,
                details: patient.homeCareInstructions,
                rawObject: patient
            });
        }

        // Apply Filters
        return events.filter(item => {
            // Category filter
            if (timelineCategory === 'sessions' && item.type !== 'session') return false;
            if (timelineCategory === 'evolutions' && item.type !== 'evolution') return false;
            if (timelineCategory === 'evaluations' && item.type !== 'evaluation') return false;
            if (timelineCategory === 'contracts' && item.type !== 'contract') return false;
            if (timelineCategory === 'documents' && item.type !== 'document') return false;
            if (timelineCategory === 'guardian' && item.type !== 'guardian_note') return false;

            // Professional filter
            if (timelineProfessional !== 'all' && item.professionalName !== timelineProfessional) return false;

            // Period filter
            if (timelinePeriod !== 'all') {
                const itemDate = new Date(item.date);
                const now = new Date();
                if (timelinePeriod === 'this_month') {
                    if (itemDate.getMonth() !== now.getMonth() || itemDate.getFullYear() !== now.getFullYear()) return false;
                } else if (timelinePeriod === 'three_months') {
                    const threeMonthsAgo = new Date();
                    threeMonthsAgo.setMonth(now.getMonth() - 3);
                    if (itemDate < threeMonthsAgo) return false;
                }
            }

            // Search filter
            if (timelineSearch.trim()) {
                const q = timelineSearch.toLowerCase();
                const matchText = (item.title + ' ' + item.subtitle + ' ' + (item.details || '')).toLowerCase();
                if (!matchText.includes(q)) return false;
            }

            return true;
        }).sort((a, b) => {
            const timeA = new Date(a.date + (a.time ? 'T' + a.time : 'T00:00:00')).getTime();
            const timeB = new Date(b.date + (b.time ? 'T' + b.time : 'T00:00:00')).getTime();
            return timelineSortOrder === 'desc' ? timeB - timeA : timeA - timeB;
        });
    }, [patientHistory, evolutions, evaluations, contracts, patientDocuments, patient.homeCareInstructions, timelineCategory, timelineProfessional, timelinePeriod, timelineSearch, timelineSortOrder, professionals]);

    // Summary Counters
    const counters = useMemo(() => {
        return {
            evaluations: evaluations.length,
            evolutions: evolutions.length,
            documents: patientDocuments.length,
            scheduled: patientHistory.filter(s => s.status === 'Agendada' || s.status === 'Confirmada').length,
            completed: patientHistory.filter(s => s.status === 'Realizada' || s.status === 'Atendido').length,
            cancelled: patientHistory.filter(s => s.status === 'Cancelada' || s.status === 'Cancelado').length,
            noShow: patientHistory.filter(s => s.status === 'Falta' || s.status === 'Faltou').length,
            hasGuardian: !!patient.hasGuardian
        };
    }, [evaluations, evolutions, patientDocuments, patientHistory, patient.hasGuardian]);

    // Group Timeline Events by Date
    const groupedTimeline = useMemo(() => {
        const groups: { date: string; formattedDate: string; items: TimelineEvent[] }[] = [];
        timelineEvents.forEach(ev => {
            const lastGroup = groups[groups.length - 1];
            if (lastGroup && lastGroup.date === ev.date) {
                lastGroup.items.push(ev);
            } else {
                const d = new Date(ev.date + 'T00:00:00');
                const formattedDate = isNaN(d.getTime()) ? ev.date : d.toLocaleDateString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric'
                });
                groups.push({
                    date: ev.date,
                    formattedDate,
                    items: [ev]
                });
            }
        });
        return groups;
    }, [timelineEvents]);

    const handlePrint = () => {
        window.print();
    };

    return (
        <div className="space-y-4 animate-fade-in pb-10">
            {/* Top Navigation Header Clean */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:px-6 rounded-2xl border border-slate-200/90 shadow-xs">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer group"
                        title="Voltar para lista de pacientes"
                    >
                        <span>← Voltar para Pacientes</span>
                    </button>
                    <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Prontuário & Histórico</span>
                            <span className="text-slate-300">•</span>
                            <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">{unitName}</span>
                            {calculatedAge !== null && (
                                <span className="text-xs text-slate-500 font-medium">({calculatedAge} anos)</span>
                            )}
                        </div>
                        <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2 max-w-full sm:max-w-[420px]">
                            <span className="truncate break-all" title={patient.name}>{patient.name}</span>
                            {patient.isSocialName && patient.socialName && (
                                <span className="text-xs font-normal text-slate-500 italic truncate">({patient.socialName})</span>
                            )}
                        </h1>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    {onEdit && (
                        <button
                            type="button"
                            onClick={() => onEdit(patient)}
                            className="px-3.5 py-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="Editar cadastro e alterar nome do paciente"
                        >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Editar Cadastro</span>
                        </button>
                    )}
                    {onDelete && (
                        <button
                            type="button"
                            onClick={handleDeleteClick}
                            className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="Excluir este paciente"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Excluir</span>
                        </button>
                    )}
                    <button
                        onClick={() => navigate(`/agenda?patientId=${patient.id}`)}
                        className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                        Ver na Agenda
                    </button>
                    <button
                        onClick={() => setIsDocGenModalOpen(true)}
                        className="px-3.5 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                    >
                        Gerar Documento
                    </button>
                    <button
                        onClick={handlePrint}
                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer"
                    >
                        Imprimir Prontuário
                    </button>
                </div>
            </div>

            {/* Main Layout Grid */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden flex flex-col lg:flex-row min-h-[750px]">
                {/* Left Sidebar Clean */}
                <div className="w-full lg:w-72 bg-slate-50/70 border-r border-slate-200/80 p-5 flex flex-col items-center flex-shrink-0 space-y-4">
                    {/* Patient Photo */}
                    <div className="relative group">
                        <div className="w-28 h-28 rounded-full overflow-hidden shadow-md border-4 border-white relative bg-white">
                            {currentPhoto ? (
                                <img src={currentPhoto} alt={patient.name} className="w-full h-full object-cover" />
                            ) : (
                                <div className="w-full h-full bg-blue-100 flex items-center justify-center text-blue-600 font-extrabold text-3xl">
                                    {patient.name.charAt(0)}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="text-center w-full">
                        <h2 className="text-base font-bold text-slate-900 leading-snug break-all">{patient.name}</h2>
                        {patient.phone && (
                            <a
                                href={getWhatsappUrl(patient.phone)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs text-emerald-600 hover:text-emerald-700 font-semibold inline-flex items-center gap-1 hover:underline mt-0.5"
                            >
                                <span>WhatsApp: {formatPhone(patient.phone)}</span>
                            </a>
                        )}
                        <div className="flex items-center justify-center gap-2 mt-2">
                            {onEdit && (
                                <button
                                    type="button"
                                    onClick={() => onEdit(patient)}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Editar nome e dados cadastrais"
                                >
                                    <Edit2 className="w-3 h-3" />
                                    <span>Editar</span>
                                </button>
                            )}
                            {onDelete && (
                                <button
                                    type="button"
                                    onClick={handleDeleteClick}
                                    className="px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 transition-colors flex items-center gap-1 cursor-pointer"
                                    title="Excluir paciente"
                                >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Excluir</span>
                                </button>
                            )}
                        </div>
                        {patient.briefDiagnosis && (
                            <p className="text-[11px] text-slate-600 font-medium bg-slate-100 p-2 rounded-lg mt-2 text-left">
                                <strong className="text-slate-800">Diagnóstico:</strong> {patient.briefDiagnosis}
                            </p>
                        )}
                    </div>

                    {/* Badge do Responsável / Criança (Araranguá) */}
                    {patient.hasGuardian && patient.guardianName && (
                        <div className="w-full bg-indigo-50/80 border border-indigo-200 p-3 rounded-xl text-left">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block mb-0.5">
                                Responsável Legal ({patient.guardianRelationship || 'Mãe'})
                            </span>
                            <p className="text-xs font-bold text-slate-900">{patient.guardianName}</p>
                            {patient.guardianPhone && (
                                <a
                                    href={getWhatsappUrl(patient.guardianPhone, `Olá ${patient.guardianName}! Entramos em contato da FisioStar sobre o atendimento de ${patient.name}.`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[11px] text-indigo-600 hover:underline font-semibold block mt-0.5"
                                >
                                    Enviar WhatsApp ao Responsável
                                </a>
                            )}
                        </div>
                    )}

                    {/* Resumo do Plano (Sidebar enxuta sem duplicar botões da aba Financeiro) */}
                    <div className="w-full bg-white p-3 rounded-xl border border-slate-200 text-left">
                        <div className="flex justify-between items-center mb-0.5">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Plano</span>
                            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${patient.plan && patient.plan.remainingSessions > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                {patient.plan ? (patient.plan.remainingSessions > 0 ? 'Ativo' : 'Esgotado') : 'Sem Plano'}
                            </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 truncate">{patient.plan?.name || 'Nenhum plano vinculado'}</p>
                        {patient.plan && patient.plan.totalSessions > 0 ? (
                            <>
                                <p className="text-[11px] text-blue-600 font-bold mt-0.5">
                                    {Math.max(0, patient.plan.totalSessions - (patient.plan.remainingSessions || 0))} feitas · {patient.plan.remainingSessions || 0} de {patient.plan.totalSessions} rest.
                                </p>
                                {Array.isArray(patient.plan.modalityQuotas) && patient.plan.modalityQuotas.length > 0 && (
                                    <div className="mt-1.5 space-y-1 border-t border-slate-100 pt-1.5">
                                        {patient.plan.modalityQuotas.map((q, idx) => (
                                            <div key={`${q.modality}-${idx}`} className="flex items-center justify-between text-[10px]">
                                                <span className="font-semibold text-slate-600 truncate pr-1">{q.modality}</span>
                                                <span className="font-bold text-indigo-700 whitespace-nowrap">
                                                    {q.remainingSessions}/{q.totalSessions}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="text-[11px] text-slate-500 mt-0.5">Sem sessões ativas</p>
                        )}
                        <button
                            type="button"
                            onClick={() => setActiveTab('financial')}
                            className="mt-2 w-full py-1.5 px-2.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs rounded-lg transition-colors flex items-center justify-center gap-1.5 border border-blue-200 cursor-pointer whitespace-nowrap"
                        >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>Gerenciar Financeiro</span>
                        </button>
                    </div>

                    {/* Filtros Rápidos da Timeline com Contadores */}
                    <div className="w-full space-y-1 pt-1 border-t border-slate-200">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5 px-1">
                            Filtros do Histórico
                        </span>
                        
                        <button
                            type="button"
                            onClick={() => { setActiveTab('timeline'); setTimelineCategory('all'); }}
                            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'all' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                        >
                            <span>Todas as Atividades</span>
                            <span className="text-[11px] font-mono">{timelineEvents.length}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('timeline'); setTimelineCategory('evaluations'); }}
                            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'evaluations' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                        >
                            <span>Avaliações</span>
                            <span className="text-[11px] font-mono">{counters.evaluations}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('timeline'); setTimelineCategory('evolutions'); }}
                            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'evolutions' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                        >
                            <span>Evoluções</span>
                            <span className="text-[11px] font-mono">{counters.evolutions}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('timeline'); setTimelineCategory('sessions'); }}
                            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'sessions' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                        >
                            <span>Consultas & Sessões</span>
                            <span className="text-[11px] font-mono">{counters.completed + counters.scheduled}</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => { setActiveTab('timeline'); setTimelineCategory('documents'); }}
                            className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'documents' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                        >
                            <span>Atestados &amp; Anexos</span>
                            <span className="text-[11px] font-mono">{counters.documents}</span>
                        </button>

                        {patient.homeCareInstructions && (
                            <button
                                type="button"
                                onClick={() => { setActiveTab('timeline'); setTimelineCategory('guardian'); }}
                                className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center justify-between transition-colors cursor-pointer ${timelineCategory === 'guardian' && activeTab === 'timeline' ? 'bg-blue-600 text-white' : 'hover:bg-slate-100 text-slate-700'}`}
                            >
                                <span>Orientações aos Pais</span>
                                <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 rounded">Home Care</span>
                            </button>
                        )}
                    </div>

                    {/* Botões Rápidos */}
                    <div className="w-full space-y-2 pt-2 border-t border-slate-200">
                        <button
                            type="button"
                            onClick={() => { setSelectedEvolToEdit(null); setIsEvolModalOpen(true); }}
                            className="w-full py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs cursor-pointer text-center block"
                        >
                            + Nova Evolução
                        </button>
                        <button
                            type="button"
                            onClick={() => { setSelectedEvalToEdit(null); setIsEvalModalOpen(true); }}
                            className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs rounded-xl transition-all cursor-pointer text-center block"
                        >
                            + Nova Avaliação
                        </button>
                    </div>
                </div>

                {/* Right Content Area */}
                <div className="flex-1 flex flex-col min-h-0 bg-white overflow-hidden">
                    {/* Navigation Tabs Clean (todas visíveis sem corte e sem scrollbar aparente) */}
                    <div className="border-b border-slate-200 bg-slate-50/60 px-3 sm:px-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        <nav className="flex flex-wrap lg:flex-nowrap gap-1" aria-label="Tabs">
                            <button
                                onClick={() => setActiveTab('timeline')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'timeline' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Linha do Tempo</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('evaluations')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'evaluations' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Avaliações ({evaluations.length})</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('evolutions')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'evolutions' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Evoluções ({evolutions.length})</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('guardian')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'guardian' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Acomp. Pais</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('contracts')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'contracts' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Documentos &amp; Atestados ({patientDocuments.length + contracts.length})</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('financial')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'financial' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Financeiro</span>
                            </button>

                            <button
                                onClick={() => setActiveTab('info')}
                                className={`py-3 px-2.5 sm:px-3 font-bold text-xs border-b-2 transition-all whitespace-nowrap cursor-pointer ${activeTab === 'info' ? 'border-blue-600 text-blue-700 bg-white shadow-2xs rounded-t-lg' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
                            >
                                <span>Dados Pessoais</span>
                            </button>
                        </nav>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 bg-slate-50/30">
                        {/* ======================================================== */}
                        {/* TAB 1: LINHA DO TEMPO (TIMELINE UNIFICADA & CLEAN)        */}
                        {/* ======================================================== */}
                        {activeTab === 'timeline' && (
                            <div className="space-y-5 animate-fade-in max-w-4xl">
                                {/* Top Filter Bar Clean */}
                                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                                        <div className="sm:col-span-4">
                                            <input
                                                type="text"
                                                placeholder="Buscar no histórico..."
                                                value={timelineSearch}
                                                onChange={e => setTimelineSearch(e.target.value)}
                                                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            />
                                        </div>

                                        <div className="sm:col-span-3">
                                            <select
                                                value={timelineCategory}
                                                onChange={e => setTimelineCategory(e.target.value as any)}
                                                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                            >
                                                <option value="all">Mostrar: Todos os Eventos</option>
                                                <option value="sessions">Apenas Consultas & Sessões</option>
                                                <option value="evolutions">Apenas Evoluções Clínicas</option>
                                                <option value="evaluations">Apenas Avaliações</option>
                                                <option value="contracts">Apenas Contratos / Planos</option>
                                                <option value="guardian">Apenas Orientações aos Pais</option>
                                            </select>
                                        </div>

                                        <div className="sm:col-span-3">
                                            <select
                                                value={timelinePeriod}
                                                onChange={e => setTimelinePeriod(e.target.value as any)}
                                                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                            >
                                                <option value="all">Período: Todo o Histórico</option>
                                                <option value="this_month">Período: Este Mês</option>
                                                <option value="three_months">Período: Últimos 3 Meses</option>
                                            </select>
                                        </div>

                                        <div className="sm:col-span-2 flex justify-end">
                                            <button
                                                type="button"
                                                onClick={() => setTimelineSortOrder(prev => prev === 'desc' ? 'asc' : 'desc')}
                                                className="w-full text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-colors text-center cursor-pointer"
                                                title="Alternar ordem cronológica"
                                            >
                                                {timelineSortOrder === 'desc' ? 'Mais Recentes ↓' : 'Mais Antigos ↑'}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Timeline Feed */}
                                {loadingClinical || loadingHistory ? (
                                    <div className="py-12 text-center text-slate-400 text-xs">Carregando linha do tempo...</div>
                                ) : groupedTimeline.length === 0 ? (
                                    <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
                                        Nenhum registro encontrado para os filtros selecionados.
                                    </div>
                                ) : (
                                    <div className="space-y-6">
                                        {groupedTimeline.map(group => (
                                            <div key={group.date} className="space-y-3">
                                                {/* Date Badge */}
                                                <div className="inline-block">
                                                    <span className="bg-amber-500 text-white text-xs font-bold px-3 py-1 rounded-md shadow-2xs">
                                                        {group.formattedDate}
                                                    </span>
                                                </div>

                                                {/* Event Cards */}
                                                <div className="space-y-3 pl-2 border-l-2 border-slate-200 ml-3">
                                                    {group.items.map(ev => (
                                                        <div
                                                            key={ev.id}
                                                            className="bg-white p-4 rounded-xl border border-slate-200/90 shadow-xs hover:border-blue-300 transition-all ml-3 space-y-2 relative"
                                                        >
                                                            {/* Event Header */}
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div>
                                                                    <div className="flex items-center gap-2">
                                                                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                                                                            ev.type === 'session' ? 'bg-blue-50 text-blue-700' :
                                                                            ev.type === 'evolution' ? 'bg-purple-50 text-purple-700' :
                                                                            ev.type === 'evaluation' ? 'bg-teal-50 text-teal-700' :
                                                                            ev.type === 'document' ? 'bg-emerald-50 text-emerald-700' :
                                                                            ev.type === 'guardian_note' ? 'bg-indigo-50 text-indigo-700' :
                                                                            'bg-slate-100 text-slate-700'
                                                                        }`}>
                                                                            {ev.type === 'session' ? 'Consulta / Atendimento' :
                                                                             ev.type === 'evolution' ? 'Evolução Clínica' :
                                                                             ev.type === 'evaluation' ? 'Avaliação Clínica' :
                                                                             ev.type === 'document' ? (ev.badge || 'Atestado / Anexo') :
                                                                             ev.type === 'guardian_note' ? 'Orientações aos Pais' :
                                                                             'Documento'}
                                                                        </span>
                                                                        {ev.time && (
                                                                            <span className="text-xs font-mono text-slate-500 font-semibold">
                                                                                às {ev.time.substring(0, 5)}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    <h4 className="font-bold text-sm text-slate-900 mt-1">{ev.title}</h4>
                                                                    <p className="text-xs text-slate-500 font-medium">{ev.subtitle}</p>
                                                                </div>

                                                                {ev.status && (
                                                                    <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                                                        ev.status === 'Realizada' || ev.status === 'Atendido' ? 'bg-emerald-50 text-emerald-700' :
                                                                        ev.status === 'Agendada' || ev.status === 'Agendado' ? 'bg-blue-50 text-blue-700' :
                                                                        ev.status === 'Confirmada' || ev.status === 'Confirmado' ? 'bg-teal-50 text-teal-700' :
                                                                        ev.status === 'Cancelada' || ev.status === 'Cancelado' ? 'bg-amber-50 text-amber-700' :
                                                                        'bg-red-50 text-red-700'
                                                                    }`}>
                                                                        {ev.status}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {/* Event Details Content */}
                                                            {ev.details && (
                                                                <div className="bg-slate-50/80 p-3 rounded-lg border border-slate-100 text-xs text-slate-700 whitespace-pre-wrap">
                                                                    {ev.details}
                                                                </div>
                                                            )}

                                                            {/* Pontos de Dor (Escala EVA) */}
                                                            {ev.rawObject?.pain_points && Array.isArray(ev.rawObject.pain_points) && ev.rawObject.pain_points.length > 0 && (
                                                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Pontos de Dor (EVA):</span>
                                                                    {ev.rawObject.pain_points.map((p: any) => (
                                                                        <span
                                                                            key={p.id || Math.random()}
                                                                            className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-100"
                                                                        >
                                                                            <span>{p.label || 'Ponto'}</span>
                                                                            <span className="bg-rose-600 text-white text-[10px] px-1 rounded-full">{p.intensity}/10</span>
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}

                                                            {/* Anexos e Exames */}
                                                            {ev.rawObject?.attachments && Array.isArray(ev.rawObject.attachments) && ev.rawObject.attachments.length > 0 && (
                                                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Exames / Laudos:</span>
                                                                    {ev.rawObject.attachments.map((fileUrl: string, idx: number) => (
                                                                        <a
                                                                            key={idx}
                                                                            href={fileUrl}
                                                                            target="_blank"
                                                                            rel="noopener noreferrer"
                                                                            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors border border-blue-100"
                                                                        >
                                                                            <span>📎 Anexo {idx + 1}</span>
                                                                        </a>
                                                                    ))}
                                                                </div>
                                                            )}

                                                            {/* Fotos Clínicas */}
                                                            {ev.rawObject?.images && Array.isArray(ev.rawObject.images) && ev.rawObject.images.length > 0 && (
                                                                <div className="pt-1">
                                                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Fotos Posturais / Clínicas:</span>
                                                                    <div className="flex flex-wrap gap-2">
                                                                        {ev.rawObject.images.map((imgUrl: string, idx: number) => (
                                                                            <a
                                                                                key={idx}
                                                                                href={imgUrl}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="relative group block w-16 h-16 rounded-lg overflow-hidden border border-slate-200 shadow-2xs hover:opacity-90 transition-opacity"
                                                                            >
                                                                                <img src={imgUrl} alt={`Foto Clínica ${idx + 1}`} className="w-full h-full object-cover" />
                                                                            </a>
                                                                        ))}
                                                                    </div>
                                                                </div>
                                                            )}

                                                            {/* Event Actions */}
                                                            <div className="flex items-center justify-end gap-2 pt-1">
                                                                {ev.type === 'session' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setSelectedEvolToEdit(null); setIsEvolModalOpen(true); }}
                                                                        className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                                                    >
                                                                        Registrar Evolução →
                                                                    </button>
                                                                )}
                                                                {ev.type === 'evolution' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setSelectedEvolToEdit(ev.rawObject); setIsEvolModalOpen(true); }}
                                                                        className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                                                                    >
                                                                        Ver Detalhes
                                                                    </button>
                                                                )}
                                                                {ev.type === 'evaluation' && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => { setSelectedEvalToEdit(ev.rawObject); setIsEvalModalOpen(true); }}
                                                                        className="text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                                                                    >
                                                                        Ver Avaliação Completa
                                                                    </button>
                                                                )}
                                                                {ev.type === 'document' && ev.rawObject?.filePath && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={async () => {
                                                                            try {
                                                                                const url = await storageApi.getSignedDocumentUrl(ev.rawObject.filePath);
                                                                                window.open(url, '_blank', 'noopener,noreferrer');
                                                                            } catch {
                                                                                toast.error('Erro ao abrir anexo.');
                                                                            }
                                                                        }}
                                                                        className="text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer"
                                                                    >
                                                                        Ver Anexo →
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 2: AVALIAÇÕES CLÍNICAS (ANAMNESE)                    */}
                        {/* ======================================================== */}
                        {activeTab === 'evaluations' && (
                            <div className="space-y-4 animate-fade-in max-w-4xl">
                                <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                                    <div>
                                        <h3 className="font-bold text-slate-900 text-sm">Avaliações Clínicas</h3>
                                        <p className="text-xs text-slate-500">Histórico de diagnósticos cinético-funcionais e anamneses.</p>
                                    </div>
                                    <button
                                        onClick={() => { setSelectedEvalToEdit(null); setIsEvalModalOpen(true); }}
                                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer"
                                    >
                                        + Nova Avaliação
                                    </button>
                                </div>

                                {evaluations.length === 0 ? (
                                    <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
                                        Nenhuma avaliação cadastrada para este paciente.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {evaluations.map(ev => (
                                            <div key={ev.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
                                                <div className="flex justify-between items-center">
                                                    <span className="font-bold text-sm text-slate-900">{ev.date} - {ev.specialty || 'Fisioterapia'}</span>
                                                    <button
                                                        onClick={() => { setSelectedEvalToEdit(ev); setIsEvalModalOpen(true); }}
                                                        className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                                                    >
                                                        Editar
                                                    </button>
                                                </div>
                                                <p className="text-xs text-slate-700"><strong>Queixa:</strong> {ev.chiefComplaint}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 3: EVOLUÇÕES CLÍNICAS                                */}
                        {/* ======================================================== */}
                        {activeTab === 'evolutions' && (
                            <div className="space-y-4 animate-fade-in max-w-4xl">
                                <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                                    <div>
                                        <h3 className="font-bold text-slate-900 text-sm">Evoluções Diárias de Tratamento</h3>
                                        <p className="text-xs text-slate-500">Condutas fisioterapêuticas e resposta clínica.</p>
                                    </div>
                                    <button
                                        onClick={() => { setSelectedEvolToEdit(null); setIsEvolModalOpen(true); }}
                                        className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer"
                                    >
                                        + Nova Evolução
                                    </button>
                                </div>

                                {evolutions.length === 0 ? (
                                    <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
                                        Nenhuma evolução clínica registrada.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {evolutions.map(ev => (
                                            <div key={ev.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2">
                                                <div className="flex justify-between items-center">
                                                    <span className="font-bold text-sm text-slate-900">{ev.date} • {ev.specialty || 'Fisioterapia'}</span>
                                                    <button
                                                        onClick={() => { setSelectedEvolToEdit(ev); setIsEvolModalOpen(true); }}
                                                        className="text-xs font-bold text-blue-600 hover:underline cursor-pointer"
                                                    >
                                                        Visualizar / Editar
                                                    </button>
                                                </div>
                                                <p className="text-xs text-slate-700 whitespace-pre-wrap">{ev.conduct || ev.subjective}</p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 4: ACOMPANHAMENTO DOS PAIS & PEDIÁTRICO (ARARANGUÁ)  */}
                        {/* ======================================================== */}
                        {activeTab === 'guardian' && (
                            <div className="space-y-5 animate-fade-in max-w-4xl">
                                <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                    <div className="flex justify-between items-center border-b border-slate-100 pb-3">
                                        <div>
                                            <h3 className="font-bold text-slate-900 text-base">Acompanhamento Familiar & Pediátrico</h3>
                                            <p className="text-xs text-slate-500">Orientações domiciliares (Home Care) e comunicação direta com pais e cuidadores.</p>
                                        </div>
                                        {patient.guardianPhone && (
                                            <a
                                                href={getWhatsappUrl(patient.guardianPhone, `Olá ${patient.guardianName || 'Família'}! Aqui estão as orientações domiciliares de ${patient.name}:\n\n${patient.homeCareInstructions || 'Sem orientações cadastradas no momento.'}`)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs inline-flex items-center gap-1.5"
                                            >
                                                Enviar Orientações no WhatsApp
                                            </a>
                                        )}
                                    </div>

                                    {/* Resumo ou Formulário do Responsável */}
                                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100 space-y-4">
                                        <div className="flex flex-wrap justify-between items-center gap-2">
                                            <span className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                                Dados do Responsável Legal (Mãe, Pai ou Tutor)
                                            </span>
                                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 cursor-pointer">
                                                <input
                                                    type="checkbox"
                                                    checked={editHasGuardian}
                                                    onChange={e => setEditHasGuardian(e.target.checked)}
                                                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                                                />
                                                <span>Vincular Responsável ao Paciente</span>
                                            </label>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                                            <div className="sm:col-span-5">
                                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Nome do Responsável</label>
                                                <input
                                                    type="text"
                                                    value={editGuardianName}
                                                    onChange={e => setEditGuardianName(e.target.value)}
                                                    placeholder="Ex: Maria Silva"
                                                    className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                />
                                            </div>
                                            <div className="sm:col-span-3">
                                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">Parentesco</label>
                                                <select
                                                    value={editGuardianRelationship}
                                                    onChange={e => setEditGuardianRelationship(e.target.value)}
                                                    className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                >
                                                    <option value="Mãe">Mãe</option>
                                                    <option value="Pai">Pai</option>
                                                    <option value="Avó/Avô">Avó / Avô</option>
                                                    <option value="Tutor Legal">Tutor Legal</option>
                                                    <option value="Cuidador">Cuidador</option>
                                                    <option value="Outro">Outro</option>
                                                </select>
                                            </div>
                                            <div className="sm:col-span-4">
                                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">WhatsApp do Responsável</label>
                                                <input
                                                    type="text"
                                                    value={editGuardianPhone}
                                                    onChange={e => setEditGuardianPhone(maskPhone(e.target.value))}
                                                    placeholder="(00) 00000-0000"
                                                    className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                />
                                            </div>
                                            <div className="sm:col-span-6">
                                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">CPF do Responsável</label>
                                                <input
                                                    type="text"
                                                    maxLength={14}
                                                    value={editGuardianCpf}
                                                    onChange={e => setEditGuardianCpf(maskCpf(e.target.value))}
                                                    placeholder="000.000.000-00"
                                                    className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                />
                                            </div>
                                            <div className="sm:col-span-6">
                                                <label className="text-[11px] font-semibold text-slate-600 block mb-1">E-mail do Responsável</label>
                                                <input
                                                    type="email"
                                                    value={editGuardianEmail}
                                                    onChange={e => setEditGuardianEmail(e.target.value)}
                                                    placeholder="responsavel@email.com"
                                                    className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                />
                                            </div>
                                        </div>

                                        <div className="flex justify-end pt-1">
                                            <button
                                                type="button"
                                                onClick={handleSaveInfo}
                                                disabled={savingInfo}
                                                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {savingInfo ? 'Salvando...' : 'Salvar Dados do Responsável'}
                                            </button>
                                        </div>
                                    </div>

                                    {/* Orientações Domiciliares (Home Care) */}
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center">
                                            <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">
                                                Orientações e Exercícios para Casa (Home Care)
                                            </label>
                                            <span className="text-[11px] text-slate-400">Recomendações práticas para os pais</span>
                                        </div>
                                        <textarea
                                            rows={5}
                                            value={editHomeCareInstructions}
                                            onChange={e => setEditHomeCareInstructions(e.target.value)}
                                            placeholder="Ex: Realizar alongamento de cadeia posterior 2x ao dia por 30 segundos. Manter postura alinhada durante os estudos..."
                                            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        />
                                        <div className="flex justify-end">
                                            <button
                                                type="button"
                                                onClick={handleSaveInfo}
                                                disabled={savingInfo}
                                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                                            >
                                                {savingInfo ? 'Salvando...' : 'Salvar Orientações'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 5: DOCUMENTOS, ATESTADOS & CONTRATOS                 */}
                        {/* ======================================================== */}
                        {activeTab === 'contracts' && (
                            <div className="space-y-6 animate-fade-in max-w-4xl">
                                <PatientDocumentsSection
                                    patient={patient}
                                    documents={patientDocuments}
                                    activePlanRow={patientPlansHistory[0] || null}
                                    uploadedByName={systemUser?.name}
                                    onDocumentAdded={(doc) => setPatientDocuments(prev => [doc, ...prev])}
                                    onDocumentDeleted={(id) => setPatientDocuments(prev => prev.filter(d => d.id !== id))}
                                    onPlanExtended={async () => {
                                        const [updatedPatient, refreshedPlans] = await Promise.all([
                                            patientsApi.getById(patient.id),
                                            patientPlansApi.getByPatientId(patient.id)
                                        ]);
                                        setPatient(updatedPatient);
                                        onUpdatePatient?.(updatedPatient);
                                        setPatientPlansHistory(refreshedPlans || []);
                                    }}
                                    onRequestConfirm={onRequestConfirm}
                                />

                                <div className="space-y-4 pt-2 border-t border-slate-200">
                                    <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                                        <div>
                                            <h3 className="font-bold text-slate-900 text-sm">Contratos &amp; Documentos Assinados</h3>
                                            <p className="text-xs text-slate-500">Termos de consentimento e contratos de tratamento.</p>
                                        </div>
                                        <button
                                            onClick={() => setIsDocGenModalOpen(true)}
                                            className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer"
                                        >
                                            + Gerar Novo Documento
                                        </button>
                                    </div>

                                    {contracts.length === 0 ? (
                                        <div className="p-8 bg-white rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
                                            Nenhum contrato gerado para este paciente.
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {contracts.map(c => (
                                                <div key={c.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex justify-between items-center">
                                                    <div>
                                                        <p className="font-bold text-sm text-slate-900">{c.planName || 'Termo de Atendimento'}</p>
                                                        <p className="text-xs text-slate-500">{c.createdAt ? new Date(c.createdAt).toLocaleDateString('pt-BR') : ''}</p>
                                                    </div>
                                                    <span className={`text-xs font-bold px-2.5 py-1 rounded-full ${c.status === 'signed' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                        {c.status === 'signed' ? 'Assinado' : 'Pendente'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 6: FINANCEIRO & PLANOS                               */}
                        {/* ======================================================== */}
                        {activeTab === 'financial' && (
                            <div className="space-y-6 animate-fade-in max-w-4xl">
                                {/* Card Principal de Gestão do Plano */}
                                <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-5">
                                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-100 pb-4">
                                        <div>
                                            <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                                <CreditCard className="w-5 h-5 text-blue-600" />
                                                Plano de Tratamento & Saldo
                                            </h3>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Gerencie o pacote de sessões, lançamentos de novos planos e histórico contratado.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleOpenPlanModal()}
                                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                            >
                                                <Plus className="w-4 h-4 shrink-0" />
                                                <span>Lançar Novo Plano</span>
                                            </button>
                                        </div>
                                    </div>

                                    {/* Grid dos 4 Pilares do Plano Atual (exibido apenas quando há plano vinculado) */}
                                    {!patient.plan ? (
                                        <div className="p-6 bg-slate-50/70 rounded-xl border border-dashed border-slate-200 text-center space-y-1">
                                            <p className="text-sm font-bold text-slate-700">Nenhum plano vinculado no momento</p>
                                            <p className="text-xs text-slate-500">
                                                Clique em <strong>Lançar Novo Plano</strong> acima para vincular um pacote ou registrar atendimento avulso.
                                            </p>
                                        </div>
                                    ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                                        {/* 1. Plano */}
                                        <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100">
                                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                                                Plano Contratado
                                            </span>
                                            <p className="text-sm font-bold text-slate-900 truncate">
                                                {patient.plan?.name || 'Particular / Avulso'}
                                            </p>
                                            <div className="mt-2">
                                                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                                    patient.plan && patient.plan.remainingSessions > 0
                                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                                                }`}>
                                                    <span className={`w-1.5 h-1.5 rounded-full ${patient.plan && patient.plan.remainingSessions > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                                                    {patient.plan ? (patient.plan.remainingSessions > 0 ? 'Plano Ativo' : 'Pacote Esgotado') : 'Sem Pacote'}
                                                </span>
                                            </div>
                                        </div>

                                        {/* 2. Sessões & Saldo */}
                                        <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100">
                                            <div className="flex justify-between items-center mb-1.5">
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                                    Sessões Restantes
                                                </span>
                                                {patient.plan && !(Array.isArray(patient.plan.modalityQuotas) && patient.plan.modalityQuotas.length > 0) && (
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleQuickAdjustSessions(-1)}
                                                            title="Diminuir 1 sessão"
                                                            className="w-5 h-5 flex items-center justify-center bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded text-xs font-bold cursor-pointer"
                                                        >
                                                            -
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleQuickAdjustSessions(1)}
                                                            title="Adicionar 1 sessão extra"
                                                            className="w-5 h-5 flex items-center justify-center bg-white border border-slate-200 text-blue-700 hover:bg-blue-50 rounded text-xs font-bold cursor-pointer"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                            {Array.isArray(patient.plan?.modalityQuotas) && patient.plan.modalityQuotas.length > 0 ? (
                                                <div className="space-y-2.5 mt-1">
                                                    {patient.plan.modalityQuotas.map((q, qIdx) => {
                                                        const pct = q.totalSessions > 0 ? Math.min(100, Math.max(0, (q.remainingSessions / q.totalSessions) * 100)) : 0;
                                                        return (
                                                            <div key={`${q.modality}-${qIdx}`} className="space-y-1">
                                                                <div className="flex items-center justify-between gap-1.5">
                                                                    <span className="text-[11px] font-bold text-slate-800 truncate">{q.modality}</span>
                                                                    <div className="flex items-center gap-1 shrink-0">
                                                                        <span className="text-[11px] font-bold text-blue-600">
                                                                            {q.remainingSessions}/{q.totalSessions}
                                                                        </span>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleQuickAdjustModalityQuota(qIdx, -1)}
                                                                            title={`Diminuir 1 aula de ${q.modality}`}
                                                                            className="w-4 h-4 flex items-center justify-center bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded text-[10px] font-bold cursor-pointer"
                                                                        >
                                                                            -
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleQuickAdjustModalityQuota(qIdx, 1)}
                                                                            title={`Adicionar 1 aula de ${q.modality}`}
                                                                            className="w-4 h-4 flex items-center justify-center bg-white border border-slate-200 text-blue-700 hover:bg-blue-50 rounded text-[10px] font-bold cursor-pointer"
                                                                        >
                                                                            +
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                                    <div
                                                                        className={`h-full rounded-full transition-all duration-300 ${
                                                                            pct > 50 ? 'bg-blue-600' : pct > 20 ? 'bg-amber-500' : 'bg-red-500'
                                                                        }`}
                                                                        style={{ width: `${pct}%` }}
                                                                    />
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                    <p className="text-[10px] text-slate-500 font-medium pt-0.5">
                                                        Total: {patient.plan.remainingSessions} de {patient.plan.totalSessions} restantes
                                                    </p>
                                                </div>
                                            ) : (
                                                <>
                                                    <p className="text-sm font-bold text-blue-600">
                                                        {patient.plan?.remainingSessions || 0} <span className="text-xs text-slate-500 font-normal">restantes de {patient.plan?.totalSessions || 0}</span>
                                                    </p>
                                                    {patient.plan && patient.plan.totalSessions > 0 && (
                                                        <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                                            {Math.max(0, patient.plan.totalSessions - (patient.plan.remainingSessions || 0))} realizada(s)
                                                        </p>
                                                    )}
                                                    {/* Barra de Progresso Visual */}
                                                    {patient.plan && patient.plan.totalSessions > 0 && (
                                                        <div className="mt-2.5">
                                                            <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                                                                <div
                                                                    className={`h-full rounded-full transition-all duration-300 ${
                                                                        (patient.plan.remainingSessions / patient.plan.totalSessions) > 0.5
                                                                            ? 'bg-blue-600'
                                                                            : (patient.plan.remainingSessions / patient.plan.totalSessions) > 0.2
                                                                            ? 'bg-amber-500'
                                                                            : 'bg-red-500'
                                                                    }`}
                                                                    style={{ width: `${Math.min(100, Math.max(0, ((patient.plan.remainingSessions || 0) / patient.plan.totalSessions) * 100))}%` }}
                                                                />
                                                            </div>
                                                        </div>
                                                    )}
                                                </>
                                            )}
                                        </div>

                                        {/* 3. Valor & Pagamento */}
                                        <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100 flex flex-col justify-between">
                                            <div>
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1.5">
                                                    Valor & Pagamento
                                                </span>
                                                <p className="text-sm font-bold text-slate-900">
                                                    {patient.plan?.totalPaid ? `R$ ${Number(patient.plan.totalPaid).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : 'R$ 0,00'}
                                                </p>
                                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            const activePkg = patientPlansHistory[0];
                                                            if (activePkg) handleTogglePaymentStatus(activePkg);
                                                        }}
                                                        title="Clique para alternar status de pagamento e integrar ao Financeiro"
                                                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full transition-all cursor-pointer ${
                                                            patient.plan?.paymentStatus === 'paid'
                                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                                                : 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
                                                        }`}
                                                    >
                                                        {patient.plan?.paymentStatus === 'paid' ? (
                                                            <>
                                                                <Check className="w-2.5 h-2.5 text-emerald-600" />
                                                                Pago
                                                            </>
                                                        ) : patient.plan?.paymentStatus === 'partial' ? (
                                                            <>
                                                                <Clock className="w-2.5 h-2.5 text-amber-600" />
                                                                Parcial
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Clock className="w-2.5 h-2.5 text-amber-600" />
                                                                Pendente
                                                            </>
                                                        )}
                                                    </button>
                                                    {patient.plan?.paymentMethod && (() => {
                                                        const pm = formatPaymentMethodSummary(patient.plan.paymentMethod, patient.plan.paymentHistory);
                                                        return (
                                                            <span
                                                                className="text-[10px] font-semibold text-slate-500 uppercase"
                                                                title={pm.title}
                                                            >
                                                                {pm.label}
                                                            </span>
                                                        );
                                                    })()}
                                                </div>
                                                {patient.plan?.paymentStatus !== 'paid' && Number(patient.plan?.totalPaid || 0) > 0 && (() => {
                                                    const tot = Number(patient.plan?.totalPaid || 0);
                                                    const paid = Number(patient.plan?.amountPaid ?? 0);
                                                    const debt = Math.max(0, Number((tot - paid).toFixed(2)));
                                                    return (
                                                        <div className="mt-1.5 text-[10px] space-y-0.5">
                                                            {paid > 0 && (
                                                                <p className="text-emerald-700 font-semibold">
                                                                    Pago: R$ {paid.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                                </p>
                                                            )}
                                                            <p className="text-red-600 font-bold">
                                                                Saldo Devedor: R$ {debt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                            </p>
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                            {patient.plan?.paymentStatus !== 'paid' && patientPlansHistory.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenAbateModal(patientPlansHistory[0])}
                                                    className="mt-2.5 w-full py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] rounded-lg transition-colors flex items-center justify-center gap-1 shadow-xs cursor-pointer"
                                                >
                                                    <DollarSign className="w-3 h-3" />
                                                    {patient.plan?.paymentStatus === 'partial' ? 'Abater Saldo Devedor' : 'Receber / Abater'}
                                                </button>
                                            )}
                                        </div>

                                        {/* 4. Validade & Prorrogação (Atestado / Recesso / Reposição) */}
                                        {(() => {
                                            const renewal = getPlanRenewalStatus(patient.plan);
                                            return (
                                                <div className="bg-slate-50/80 p-4 rounded-xl border border-slate-100 space-y-2">
                                                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                                                        Validade Prevista
                                                    </span>
                                                    <p className="text-sm font-semibold text-slate-800">
                                                        {patient.plan?.expiresAt ? formatIsoToBr(patient.plan.expiresAt) : 'Sem validade definida'}
                                                    </p>
                                                    <p className={`text-[11px] font-semibold ${
                                                        renewal.state === 'needs_renewal' ? 'text-rose-600' :
                                                        renewal.state === 'ending_soon' ? 'text-amber-700' :
                                                        renewal.state === 'extended_balance' ? 'text-blue-700' :
                                                        'text-slate-500'
                                                    }`}>
                                                        {renewal.label}
                                                    </p>
                                                    {patientPlansHistory.length > 0 && renewal.remainingSessions > 0 && (
                                                        <div className="flex items-center gap-1 pt-1 flex-wrap">
                                                            {[7, 15, 30].map(days => (
                                                                <button
                                                                    key={days}
                                                                    type="button"
                                                                    disabled={extendingPlan}
                                                                    onClick={() => handleExtendActivePlan(days)}
                                                                    className="px-2 py-0.5 text-[10px] font-bold bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                                                                    title={`Prorrogar validade em +${days} dias (atestado / recesso / reposição)`}
                                                                >
                                                                    +{days}d
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}
                                    </div>
                                    )}
                                </div>

                                {/* Histórico Completo de Planos / Pacotes */}
                                <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
                                    <div className="flex justify-between items-center">
                                        <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                            <FileText className="w-4 h-4 text-blue-600" />
                                            Histórico de Planos & Pacotes Contratados
                                        </h4>
                                        <span className="text-xs text-slate-400 font-medium">
                                            {patientPlansHistory.length} registro(s)
                                        </span>
                                    </div>

                                    {patientPlansHistory.length === 0 ? (
                                        <div className="text-center py-8 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                                            <p className="text-xs text-slate-500 font-medium">Nenhum histórico anterior registrado para este paciente.</p>
                                            <button
                                                type="button"
                                                onClick={() => handleOpenPlanModal()}
                                                className="mt-3 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 font-bold text-xs rounded-lg transition-colors cursor-pointer"
                                            >
                                                Lançar o primeiro plano agora
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-xs border-collapse">
                                                <thead>
                                                    <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                                                        <th className="py-2.5 px-3 whitespace-nowrap">Data Pagto</th>
                                                        <th className="py-2.5 px-3 whitespace-nowrap">Plano / Pacote</th>
                                                        <th className="py-2.5 px-3 whitespace-nowrap">Profissional</th>
                                                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Sessões</th>
                                                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Saldo</th>
                                                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Valor</th>
                                                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Pagamento</th>
                                                        <th className="py-2.5 px-3 text-center whitespace-nowrap">Validade</th>
                                                        <th className="py-2.5 px-3 text-right whitespace-nowrap">Ações</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {patientPlansHistory.map((p, idx) => (
                                                        <tr key={p.id || idx} className="hover:bg-slate-50/60 transition-colors">
                                                            <td className="py-3 px-3 font-medium text-slate-700 whitespace-nowrap">
                                                                {p.payment_status === 'paid' && p.payment_date
                                                                    ? new Date(p.payment_date.split('T')[0] + 'T00:00:00').toLocaleDateString('pt-BR')
                                                                    : p.payment_status !== 'paid'
                                                                    ? <span className="text-amber-600 italic text-[11px]">Aguardando</span>
                                                                    : (p.created_at ? new Date(p.created_at.split('T')[0] + 'T00:00:00').toLocaleDateString('pt-BR') : '-')}
                                                            </td>
                                                            <td className="py-3 px-3 font-bold text-slate-900">
                                                                {p.name}
                                                            </td>
                                                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                                                                <span className="font-medium text-xs text-slate-700">
                                                                    {p.professionals?.name || '-'}
                                                                </span>
                                                            </td>
                                                            <td className="py-3 px-3 text-center font-semibold text-slate-700">
                                                                {p.total_sessions}
                                                            </td>
                                                            <td className="py-3 px-3 text-center">
                                                                {Array.isArray(p.modality_quotas) && p.modality_quotas.length > 0 ? (
                                                                    <div className="flex flex-col items-center gap-1">
                                                                        {p.modality_quotas.map((q: any, qIdx: number) => (
                                                                            <span
                                                                                key={`${q.modality}-${qIdx}`}
                                                                                className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 whitespace-nowrap"
                                                                            >
                                                                                {q.modality}: {q.remainingSessions}/{q.totalSessions}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                ) : (
                                                                    <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                                        p.remaining_sessions > 0
                                                                            ? 'bg-blue-50 text-blue-700'
                                                                            : 'bg-slate-100 text-slate-600'
                                                                    }`}>
                                                                        {p.remaining_sessions} restantes
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td className="py-3 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                                                {p.total_paid ? `R$ ${Number(p.total_paid).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '-'}
                                                            </td>
                                                            <td className="py-3 px-3 text-center whitespace-nowrap">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleTogglePaymentStatus(p)}
                                                                    title={p.payment_status === 'paid' ? 'Clique para alterar para Pendente' : 'Clique para confirmar pagamento e integrar ao Financeiro'}
                                                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition-all cursor-pointer ${
                                                                        p.payment_status === 'paid'
                                                                            ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                                                                            : 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 shadow-xs'
                                                                    }`}
                                                                >
                                                                    {p.payment_status === 'paid' ? (
                                                                        <>
                                                                            <Check className="w-3 h-3 text-emerald-600" />
                                                                            Pago
                                                                        </>
                                                                    ) : p.payment_status === 'partial' ? (
                                                                        <>
                                                                            <Clock className="w-3 h-3 text-amber-600" />
                                                                            Parcial
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <Clock className="w-3 h-3 text-amber-600" />
                                                                            Pendente
                                                                        </>
                                                                    )}
                                                                </button>
                                                                {p.payment_status !== 'paid' && Number(p.total_paid || 0) > 0 && (() => {
                                                                    const tot = Number(p.total_paid || 0);
                                                                    const paid = p.amount_paid !== undefined && p.amount_paid !== null ? Number(p.amount_paid) : 0;
                                                                    const debt = Math.max(0, Number((tot - paid).toFixed(2)));
                                                                    return (
                                                                        <span className="text-[10px] text-red-600 font-bold block mt-0.5 font-mono">
                                                                            Deve R$ {debt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                                        </span>
                                                                    );
                                                                })()}
                                                                {p.payment_method && (() => {
                                                                    const pm = formatPaymentMethodSummary(p.payment_method, p.payment_history);
                                                                    return (
                                                                        <span
                                                                            className="text-[10px] text-slate-400 block uppercase font-mono mt-0.5"
                                                                            title={pm.title}
                                                                        >
                                                                            {pm.label}
                                                                        </span>
                                                                    );
                                                                })()}
                                                            </td>
                                                            <td className="py-3 px-3 text-center text-slate-600 whitespace-nowrap">
                                                                {p.expires_at ? new Date(p.expires_at + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}
                                                            </td>
                                                            <td className="py-3 px-3 text-right whitespace-nowrap">
                                                                <div className="flex items-center justify-end gap-1">
                                                                    {p.payment_status !== 'paid' && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenAbateModal(p)}
                                                                            title="Abater saldo devedor ou quitar pagamento"
                                                                            className="px-2 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                                                                        >
                                                                            Abater
                                                                        </button>
                                                                    )}
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenEditPlan(p)}
                                                                        title="Editar Pacote"
                                                                        className="p-1.5 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                                    >
                                                                        <Edit2 className="w-4 h-4" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeletePlan(p)}
                                                                        title="Excluir Pacote"
                                                                        className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>

                                {/* Atendimentos Avulsos / Receitas Lançadas para o Paciente */}
                                {patientRevenues.length > 0 && (
                                    <div className="bg-white p-6 rounded-2xl border border-slate-200/90 shadow-sm space-y-4">
                                        <div className="flex justify-between items-center">
                                            <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                                <DollarSign className="w-4 h-4 text-emerald-600" />
                                                Atendimentos Avulsos & Receitas
                                            </h4>
                                            <span className="text-xs text-slate-400 font-medium">
                                                {patientRevenues.length} lançamento(s)
                                            </span>
                                        </div>
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-xs border-collapse">
                                                <thead>
                                                    <tr className="border-b border-slate-200 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                                                        <th className="py-2 px-3 whitespace-nowrap">Data</th>
                                                        <th className="py-2 px-3">Descrição</th>
                                                        <th className="py-2 px-3 text-right whitespace-nowrap">Valor</th>
                                                        <th className="py-2 px-3 text-center whitespace-nowrap">Status</th>
                                                        <th className="py-2 px-3 text-right whitespace-nowrap">Ação</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {patientRevenues.map((rev) => (
                                                        <tr key={rev.id} className="hover:bg-slate-50/60">
                                                            <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                                                                {rev.revenueDate ? new Date(rev.revenueDate.split('T')[0] + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}
                                                            </td>
                                                            <td className="py-2.5 px-3 font-semibold text-slate-800">
                                                                {rev.description}
                                                            </td>
                                                            <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                                                                R$ {Number(rev.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                            </td>
                                                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                                                    rev.received ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                                                                }`}>
                                                                    {rev.received ? 'Pago' : 'Pendente'}
                                                                </span>
                                                            </td>
                                                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                                                {!rev.received && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={async () => {
                                                                            try {
                                                                                await revenuesApi.markAsReceived(rev.id);
                                                                                setPatientRevenues((prev) => prev.map((r) => r.id === rev.id ? { ...r, received: true } : r));
                                                                                toast.success('Pagamento confirmado!');
                                                                            } catch {
                                                                                toast.error('Erro ao confirmar pagamento');
                                                                            }
                                                                        }}
                                                                        className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[10px] font-bold cursor-pointer"
                                                                    >
                                                                        Confirmar Pago
                                                                    </button>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* TAB 7: DADOS PESSOAIS & CADASTRAIS COMPLETOS             */}
                        {/* ======================================================== */}
                        {activeTab === 'info' && (
                            <div className="space-y-6 animate-fade-in max-w-4xl">
                                <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                                    <div>
                                        <h3 className="font-bold text-slate-900 text-sm">Ficha Cadastral do Paciente</h3>
                                        <p className="text-xs text-slate-500">Dados pessoais, contatos, convênio, endereço e responsáveis.</p>
                                    </div>
                                    {!isEditingInfo ? (
                                        <button
                                            type="button"
                                            onClick={() => setIsEditingInfo(true)}
                                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer"
                                        >
                                            Editar Ficha
                                        </button>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setIsEditingInfo(false)}
                                                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleSaveInfo}
                                                disabled={savingInfo}
                                                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {savingInfo ? 'Salvando...' : 'Salvar Alterações'}
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {!isEditingInfo ? (
                                    /* Modo Visualização Clean */
                                    <div className="space-y-5">
                                        {/* Card 1: Identificação */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">1. Identificação & Documentação</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Nome Completo</span>
                                                    <p className="text-sm font-semibold text-slate-900">{patient.name}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">CPF</span>
                                                    <p className="text-sm font-mono text-slate-900">{patient.cpf || '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">RG</span>
                                                    <p className="text-sm text-slate-900">{patient.rg || '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">CNS (Cartão Nacional de Saúde)</span>
                                                    <p className="text-sm font-mono text-slate-900">{patient.cns || '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Data de Nascimento</span>
                                                    <p className="text-sm text-slate-900">
                                                        {patient.birthDate ? new Date(patient.birthDate + 'T00:00:00').toLocaleDateString('pt-BR') : '-'}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Estado Civil / Sexo</span>
                                                    <p className="text-sm text-slate-900">{patient.maritalStatus || '-'} / {patient.gender || '-'}</p>
                                                </div>
                                                <div className="sm:col-span-3">
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Breve Diagnóstico Clínico</span>
                                                    <p className="text-sm text-slate-900">{patient.briefDiagnosis || 'Não informado'}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card 2: Contatos */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">2. Contatos & Comunicação</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Celular / WhatsApp</span>
                                                    <p className="text-sm font-mono text-slate-900">{patient.phone ? formatPhone(patient.phone) : '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Telefone Fixo</span>
                                                    <p className="text-sm font-mono text-slate-900">{patient.landlinePhone ? formatPhone(patient.landlinePhone) : '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">E-mail</span>
                                                    <p className="text-sm text-slate-900">{patient.email || '-'}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card 3: Convênio */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">3. Convênio de Saúde</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Convênio</span>
                                                    <p className="text-sm font-bold text-slate-900">
                                                        {agreements.find(a => a.id === patient.agreementId)?.name || 'Particular'}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Número da Carteirinha</span>
                                                    <p className="text-sm font-mono text-slate-900">{patient.insuranceCardNumber || '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="text-[11px] font-bold text-slate-400 block mb-1">Validade</span>
                                                    <p className="text-sm text-slate-900">{patient.insuranceCardExpiry || '-'}</p>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card 4: Endereço */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">4. Endereço</h4>
                                            <p className="text-sm font-semibold text-slate-800">{patient.address || 'Endereço não cadastrado'}</p>
                                        </div>

                                        {/* Card 5: Responsável Legal */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">5. Responsável Legal / Pediátrico</h4>
                                            {patient.hasGuardian ? (
                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                    <div>
                                                        <span className="text-[11px] font-bold text-slate-400 block mb-1">Nome do Responsável</span>
                                                        <p className="text-sm font-bold text-slate-900">{patient.guardianName}</p>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] font-bold text-slate-400 block mb-1">Parentesco</span>
                                                        <p className="text-sm text-slate-900">{patient.guardianRelationship}</p>
                                                    </div>
                                                    <div>
                                                        <span className="text-[11px] font-bold text-slate-400 block mb-1">Celular do Responsável</span>
                                                        <p className="text-sm font-mono text-slate-900">{patient.guardianPhone ? formatPhone(patient.guardianPhone) : '-'}</p>
                                                    </div>
                                                </div>
                                            ) : (
                                                <p className="text-xs text-slate-500">Paciente maior de idade sem responsável legal vinculado.</p>
                                            )}
                                        </div>

                                        {/* Card 6: Zona de Perigo • Excluir */}
                                        {onDelete && (
                                            <div className="bg-rose-50/60 p-5 rounded-xl border border-rose-200/90 shadow-2xs space-y-3">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                    <div>
                                                        <h4 className="text-xs font-bold text-rose-800 uppercase tracking-wider flex items-center gap-1.5">
                                                            <Trash2 className="w-4 h-4 text-rose-600" />
                                                            <span>Zona de Perigo • Exclusão do Paciente</span>
                                                        </h4>
                                                        <p className="text-xs text-rose-600 mt-0.5">
                                                            A exclusão remove permanentemente a ficha do paciente e todos os atendimentos vinculados.
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={handleDeleteClick}
                                                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                        <span>Excluir Paciente</span>
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    /* Modo Edição Completo */
                                    <form onSubmit={handleSaveInfo} className="space-y-6">
                                        {/* Seção 1: Identificação */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">1. Identificação & Documentação</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                                <div className="sm:col-span-8">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Nome Completo *</label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={editName}
                                                        onChange={e => setEditName(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 focus:ring-2 focus:ring-blue-500"
                                                    />
                                                </div>

                                                <div className="sm:col-span-4 flex items-center pt-5">
                                                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            checked={editIsSocialName}
                                                            onChange={e => setEditIsSocialName(e.target.checked)}
                                                            className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                                                        />
                                                        <span>É nome social</span>
                                                    </label>
                                                </div>

                                                {editIsSocialName && (
                                                    <div className="sm:col-span-12">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">Nome Social</label>
                                                        <input
                                                            type="text"
                                                            value={editSocialName}
                                                            onChange={e => setEditSocialName(e.target.value)}
                                                            className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        />
                                                    </div>
                                                )}

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">CPF</label>
                                                    <input
                                                        type="text"
                                                        maxLength={14}
                                                        value={editCpf}
                                                        onChange={e => setEditCpf(maskCpf(e.target.value))}
                                                        placeholder="000.000.000-00"
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">RG</label>
                                                    <input
                                                        type="text"
                                                        value={editRg}
                                                        onChange={e => setEditRg(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">CNS (Cartão SUS)</label>
                                                    <input
                                                        type="text"
                                                        value={editCns}
                                                        onChange={e => setEditCns(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Data de Nascimento</label>
                                                    <input
                                                        type="date"
                                                        value={editBirthDate}
                                                        onChange={e => setEditBirthDate(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Estado Civil</label>
                                                    <select
                                                        value={editMaritalStatus}
                                                        onChange={e => setEditMaritalStatus(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    >
                                                        <option value="">Selecione</option>
                                                        <option value="Solteiro(a)">Solteiro(a)</option>
                                                        <option value="Casado(a)">Casado(a)</option>
                                                        <option value="Divorciado(a)">Divorciado(a)</option>
                                                        <option value="Viúvo(a)">Viúvo(a)</option>
                                                        <option value="União Estável">União Estável</option>
                                                    </select>
                                                </div>

                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Sexo / Gênero</label>
                                                    <select
                                                        value={editGender}
                                                        onChange={e => setEditGender(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    >
                                                        <option value="">Selecione</option>
                                                        <option value="Feminino">Feminino</option>
                                                        <option value="Masculino">Masculino</option>
                                                        <option value="Outro">Outro</option>
                                                    </select>
                                                </div>

                                                <div className="sm:col-span-12">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Breve Diagnóstico Clínico</label>
                                                    <input
                                                        type="text"
                                                        value={editBriefDiagnosis}
                                                        onChange={e => setEditBriefDiagnosis(e.target.value)}
                                                        placeholder="Ex: Lombalgia crônica mecânica-postural"
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Seção 2: Contatos */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">2. Contatos & Comunicação</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Celular / WhatsApp *</label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={editPhone}
                                                        onChange={e => setEditPhone(maskPhone(e.target.value))}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Telefone Fixo</label>
                                                    <input
                                                        type="text"
                                                        value={editLandlinePhone}
                                                        onChange={e => setEditLandlinePhone(maskPhone(e.target.value))}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">E-mail</label>
                                                    <input
                                                        type="email"
                                                        value={editEmail}
                                                        onChange={e => setEditEmail(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Seção 3: Convênio */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">3. Convênio de Saúde</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Convênio</label>
                                                    <select
                                                        value={editAgreementId}
                                                        onChange={e => setEditAgreementId(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    >
                                                        <option value="">Particular / Próprio</option>
                                                        {agreements.map(a => (
                                                            <option key={a.id} value={a.id}>{a.name}</option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Número da Carteirinha</label>
                                                    <input
                                                        type="text"
                                                        value={editInsuranceCardNumber}
                                                        onChange={e => setEditInsuranceCardNumber(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Validade da Carteirinha</label>
                                                    <input
                                                        type="date"
                                                        value={editInsuranceCardExpiry}
                                                        onChange={e => setEditInsuranceCardExpiry(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Seção 4: Endereço */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">4. Endereço</h4>
                                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">CEP (Busca Automática)</label>
                                                    <input
                                                        type="text"
                                                        maxLength={9}
                                                        value={editCep}
                                                        onChange={e => handleCepSearch(e.target.value)}
                                                        placeholder="00000-000"
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-6">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Cidade</label>
                                                    <input
                                                        type="text"
                                                        value={editCity}
                                                        onChange={e => setEditCity(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Estado</label>
                                                    <input
                                                        type="text"
                                                        value={editState}
                                                        onChange={e => setEditState(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900 uppercase"
                                                    />
                                                </div>
                                                <div className="sm:col-span-6">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Rua / Logradouro</label>
                                                    <input
                                                        type="text"
                                                        value={editStreet}
                                                        onChange={e => setEditStreet(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-2">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Número</label>
                                                    <input
                                                        type="text"
                                                        value={editNumber}
                                                        onChange={e => setEditNumber(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                                <div className="sm:col-span-4">
                                                    <label className="text-xs font-semibold text-slate-600 block mb-1">Bairro</label>
                                                    <input
                                                        type="text"
                                                        value={editBairro}
                                                        onChange={e => setEditBairro(e.target.value)}
                                                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Seção 5: Responsável Legal & Pediátrico */}
                                        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs space-y-4">
                                            <div className="flex justify-between items-center">
                                                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide">5. Responsável Legal / Pediátrico (Araranguá)</h4>
                                                <label className="inline-flex items-center gap-2 text-xs font-semibold text-blue-600 cursor-pointer">
                                                    <input
                                                        type="checkbox"
                                                        checked={editHasGuardian}
                                                        onChange={e => setEditHasGuardian(e.target.checked)}
                                                        className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                                                    />
                                                    <span>Paciente é Criança/Adolescente/Dependente</span>
                                                </label>
                                            </div>

                                            {editHasGuardian && (
                                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 bg-indigo-50/40 p-4 rounded-xl border border-indigo-100">
                                                    <div className="sm:col-span-6">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">Nome do Responsável *</label>
                                                        <input
                                                            type="text"
                                                            value={editGuardianName}
                                                            onChange={e => setEditGuardianName(e.target.value)}
                                                            className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-3">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">Parentesco</label>
                                                        <select
                                                            value={editGuardianRelationship}
                                                            onChange={e => setEditGuardianRelationship(e.target.value)}
                                                            className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        >
                                                            <option value="Mãe">Mãe</option>
                                                            <option value="Pai">Pai</option>
                                                            <option value="Avó/Avô">Avó / Avô</option>
                                                            <option value="Tutor Legal">Tutor Legal</option>
                                                            <option value="Cuidador">Cuidador</option>
                                                            <option value="Outro">Outro</option>
                                                        </select>
                                                    </div>
                                                    <div className="sm:col-span-3">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">WhatsApp do Responsável</label>
                                                        <input
                                                            type="text"
                                                            value={editGuardianPhone}
                                                            onChange={e => setEditGuardianPhone(maskPhone(e.target.value))}
                                                            className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-6">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">CPF do Responsável</label>
                                                        <input
                                                            type="text"
                                                            maxLength={14}
                                                            value={editGuardianCpf}
                                                            onChange={e => setEditGuardianCpf(maskCpf(e.target.value))}
                                                            className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        />
                                                    </div>
                                                    <div className="sm:col-span-6">
                                                        <label className="text-xs font-semibold text-slate-600 block mb-1">E-mail do Responsável</label>
                                                        <input
                                                            type="email"
                                                            value={editGuardianEmail}
                                                            onChange={e => setEditGuardianEmail(e.target.value)}
                                                            className="w-full text-xs bg-white border border-slate-200 rounded-lg p-2.5 text-slate-900"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex justify-end gap-2 pt-2">
                                            <button
                                                type="button"
                                                onClick={() => setIsEditingInfo(false)}
                                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                            >
                                                Cancelar
                                            </button>
                                            <button
                                                type="submit"
                                                disabled={savingInfo}
                                                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                                            >
                                                {savingInfo ? 'Salvando...' : 'Salvar Alterações'}
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Modais Clínicos */}
            {isEvalModalOpen && (
                <EvaluationModal
                    isOpen={isEvalModalOpen}
                    onClose={() => { setIsEvalModalOpen(false); setSelectedEvalToEdit(null); }}
                    patientId={patient.id}
                    patientName={patient.name}
                    existingEvaluation={selectedEvalToEdit}
                    currentUnit={currentUnit}
                    onSave={(savedEval) => {
                        setEvaluations(prev => {
                            const idx = prev.findIndex(e => e.id === savedEval.id);
                            if (idx >= 0) {
                                const copy = [...prev];
                                copy[idx] = savedEval;
                                return copy;
                            }
                            return [savedEval, ...prev];
                        });
                    }}
                />
            )}

            {isEvolModalOpen && (
                <EvolutionModal
                    isOpen={isEvolModalOpen}
                    onClose={() => { setIsEvolModalOpen(false); setSelectedEvolToEdit(null); }}
                    patientId={patient.id}
                    patientName={patient.name}
                    existingEvolution={selectedEvolToEdit}
                    currentUnit={currentUnit}
                    onSave={(savedEvol) => {
                        setEvolutions(prev => {
                            const idx = prev.findIndex(e => e.id === savedEvol.id);
                            if (idx >= 0) {
                                const copy = [...prev];
                                copy[idx] = savedEvol;
                                return copy;
                            }
                            return [savedEvol, ...prev];
                        });
                    }}
                />
            )}

            {isDocGenModalOpen && (
                <DocumentGeneratorModal
                    isOpen={isDocGenModalOpen}
                    onClose={() => setIsDocGenModalOpen(false)}
                    patient={patient}
                    currentUnit={currentUnit}
                    unitName={unitName}
                />
            )}

            {/* Modal de Lançar / Vincular Plano de Tratamento */}
            {isPlanModalOpen && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity" onClick={() => !savingPlan && setIsPlanModalOpen(false)} />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl relative z-10 animate-fade-in flex flex-col max-h-[90vh] overflow-hidden border border-slate-100">
                        {/* Modal Header */}
                        <div className="flex justify-between items-center p-5 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-blue-50/30">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                    <CreditCard className="w-5 h-5 text-blue-600" />
                                    Lançar Plano de Tratamento
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Paciente: <strong className="text-slate-800">{patient.name}</strong>
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={savingPlan}
                                onClick={() => setIsPlanModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Form — Widescreen 4 colunas */}
                        <form onSubmit={handleSavePlan} className="p-6 space-y-4 overflow-y-auto">
                            {/* Linha 1: Modelo + Nome */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Modelo de Plano Cadastrado
                                    </label>
                                    <PlanTemplateCombobox
                                        templates={planTemplates}
                                        specialties={specialties}
                                        value={selectedPlanTemplateId}
                                        unitId={patient.unitId}
                                        allowCustomOption
                                        customOptionLabel="Plano Personalizado / Outro"
                                        placeholder="Buscar por nome, especialidade ou valor..."
                                        onSelect={(templateId) => handleSelectTemplate(templateId)}
                                    />
                                </div>

                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Nome do Plano / Modalidade *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="Ex: Fisioterapia Traumato (10S), Pilates 2x/Semana"
                                        value={customPlanName}
                                        onChange={(e) => setCustomPlanName(e.target.value)}
                                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                                    />
                                </div>
                            </div>

                            {/* Toggle Plano Combo (múltiplas modalidades) */}
                            <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl p-3.5 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-indigo-900">
                                        <input
                                            type="checkbox"
                                            checked={planIsCombo}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setPlanIsCombo(checked);
                                                if (checked && planModalityQuotas.length === 0) {
                                                    const initial: PlanModalityQuota[] = [
                                                        { modality: '', totalSessions: 0, remainingSessions: 0 }
                                                    ];
                                                    setPlanModalityQuotas(initial);
                                                    syncComboTotals(initial, setPlanTotalSessions, setPlanRemainingSessions);
                                                }
                                            }}
                                            className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                                        />
                                        <span>Plano Combo (múltiplas modalidades com saldo separado)</span>
                                    </label>
                                    {planIsCombo && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = [...planModalityQuotas, { modality: '', totalSessions: 0, remainingSessions: 0 }];
                                                setPlanModalityQuotas(next);
                                                syncComboTotals(next, setPlanTotalSessions, setPlanRemainingSessions);
                                            }}
                                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
                                        >
                                            + Modalidade
                                        </button>
                                    )}
                                </div>

                                {planIsCombo && (
                                    <div className="space-y-2">
                                        <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[10px] font-bold uppercase text-indigo-700 px-1">
                                            <span className="sm:col-span-5">Modalidade</span>
                                            <span className="sm:col-span-2">Total</span>
                                            <span className="sm:col-span-2">Restantes</span>
                                            <span className="sm:col-span-2">Valor R$ (opc.)</span>
                                            <span className="sm:col-span-1"></span>
                                        </div>
                                        {planModalityQuotas.map((q, idx) => (
                                            <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-white/60 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none border border-indigo-100 sm:border-0">
                                                <select
                                                    value={q.modality}
                                                    onChange={(e) => {
                                                        const next = planModalityQuotas.map((item, i) => i === idx ? { ...item, modality: e.target.value } : item);
                                                        setPlanModalityQuotas(next);
                                                    }}
                                                    className="col-span-2 sm:col-span-5 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                >
                                                    <option value="">Selecione a modalidade...</option>
                                                    {Array.from(new Set([...modalityOptions, q.modality].filter(Boolean))).map(opt => (
                                                        <option key={opt} value={opt}>{opt}</option>
                                                    ))}
                                                </select>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={q.totalSessions}
                                                    onChange={(e) => {
                                                        const val = Math.max(1, Number(e.target.value) || 0);
                                                        const next = planModalityQuotas.map((item, i) => {
                                                            if (i !== idx) return item;
                                                            const keepSynced = item.remainingSessions === item.totalSessions || item.remainingSessions > val;
                                                            return { ...item, totalSessions: val, remainingSessions: keepSynced ? val : item.remainingSessions };
                                                        });
                                                        setPlanModalityQuotas(next);
                                                        syncComboTotals(next, setPlanTotalSessions, setPlanRemainingSessions);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={q.totalSessions}
                                                    value={q.remainingSessions}
                                                    onChange={(e) => {
                                                        const val = Math.max(0, Math.min(q.totalSessions, Number(e.target.value) || 0));
                                                        const next = planModalityQuotas.map((item, i) => i === idx ? { ...item, remainingSessions: val } : item);
                                                        setPlanModalityQuotas(next);
                                                        syncComboTotals(next, setPlanTotalSessions, setPlanRemainingSessions);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-blue-600"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    placeholder="Auto"
                                                    value={q.allocatedValue ?? ''}
                                                    onChange={(e) => {
                                                        const raw = e.target.value;
                                                        const next = planModalityQuotas.map((item, i) => i === idx ? { ...item, allocatedValue: raw === '' ? undefined : Math.max(0, Number(raw)) } : item);
                                                        setPlanModalityQuotas(next);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-mono text-slate-900"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const next = planModalityQuotas.filter((_, i) => i !== idx);
                                                        setPlanModalityQuotas(next);
                                                        syncComboTotals(next, setPlanTotalSessions, setPlanRemainingSessions);
                                                    }}
                                                    className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                                                    title="Remover modalidade"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Linha 2: 4 colunas — Total, Já Realizadas, Restantes, Valor (sem zero à esquerda '032') */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Total Sessões *
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        disabled={planIsCombo}
                                        placeholder="0"
                                        value={planTotalSessions === 0 ? '' : String(planTotalSessions)}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const val = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
                                            const nextRem = (planRemainingSessions === planTotalSessions || planRemainingSessions > val) ? val : planRemainingSessions;
                                            setPlanTotalSessions(val);
                                            setPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(planStartDate, val, nextRem, planWeeklyFreq, setPlanExpiryDate, customPlanName, setPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Já Realizadas
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={planTotalSessions}
                                        disabled={planIsCombo}
                                        placeholder="0"
                                        value={(() => {
                                            const done = Math.max(0, planTotalSessions - planRemainingSessions);
                                            return done === 0 ? '' : String(done);
                                        })()}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const done = raw === '' ? 0 : Math.max(0, Math.min(planTotalSessions, parseInt(raw, 10) || 0));
                                            const nextRem = Math.max(0, planTotalSessions - done);
                                            setPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(planStartDate, planTotalSessions, nextRem, planWeeklyFreq, setPlanExpiryDate, customPlanName, setPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-emerald-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Sessões Restantes
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={planTotalSessions}
                                        disabled={planIsCombo}
                                        placeholder="0"
                                        value={planRemainingSessions === 0 ? '' : String(planRemainingSessions)}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const nextRem = raw === '' ? 0 : Math.max(0, Math.min(planTotalSessions, parseInt(raw, 10) || 0));
                                            setPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(planStartDate, planTotalSessions, nextRem, planWeeklyFreq, setPlanExpiryDate, customPlanName, setPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-blue-600 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Valor Total R$
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        placeholder="0.00"
                                        value={planTotalPaid === 0 ? '' : String(planTotalPaid)}
                                        onChange={(e) => setPlanTotalPaid(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                                    />
                                </div>
                            </div>

                            {/* Linha 3: 4 colunas — Frequência, Início, Validade Automática, Profissional */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Frequência Semanal
                                    </label>
                                    <select
                                        value={planWeeklyFreq}
                                        onChange={(e) => {
                                            const freq = e.target.value as WeeklyFrequencyOption;
                                            setPlanWeeklyFreq(freq);
                                            recomputePlanExpiry(planStartDate, planTotalSessions, planRemainingSessions, freq, setPlanExpiryDate, customPlanName, setPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="manual">Validade manual</option>
                                        <option value="0">Avulsa / 1 dia</option>
                                        <option value="1">1x na semana</option>
                                        <option value="2">2x na semana</option>
                                        <option value="3">3x na semana</option>
                                        <option value="4">4x na semana</option>
                                        <option value="5">5x na semana</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Início do Pacote
                                    </label>
                                    <input
                                        type="date"
                                        value={planStartDate}
                                        onChange={(e) => {
                                            const start = e.target.value;
                                            setPlanStartDate(start);
                                            recomputePlanExpiry(start, planTotalSessions, planRemainingSessions, planWeeklyFreq, setPlanExpiryDate, customPlanName, setPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data de Validade {planWeeklyFreq !== 'manual' && <span className="text-[10px] font-semibold text-emerald-600 normal-case">(auto)</span>}
                                    </label>
                                    <input
                                        type="date"
                                        value={planExpiryDate}
                                        onChange={(e) => {
                                            setPlanExpiryDate(e.target.value);
                                            setPlanWeeklyFreq('manual');
                                            setPlanExpiryExplanation('');
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <div className="flex items-center gap-1 mt-1">
                                        {[7, 15, 30].map(days => (
                                            <button
                                                key={days}
                                                type="button"
                                                onClick={() => {
                                                    const todayIso = getLocalTodayIso();
                                                    const base = planExpiryDate && planExpiryDate >= todayIso ? planExpiryDate : todayIso;
                                                    const next = addDaysToIso(base, days);
                                                    setPlanExpiryDate(next);
                                                    setPlanWeeklyFreq('manual');
                                                    setPlanExpiryExplanation(`Prorrogado em +${days} dias → ${formatIsoToBr(next)}`);
                                                }}
                                                className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded cursor-pointer"
                                                title={`Prorrogar em +${days} dias (atestado / recesso)`}
                                            >
                                                +{days}d
                                            </button>
                                        ))}
                                    </div>
                                    {planExpiryExplanation && (
                                        <span className="text-[10px] text-emerald-700 font-medium block mt-0.5 leading-snug">
                                            {planExpiryExplanation}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Profissional Responsável *
                                    </label>
                                    <select
                                        required
                                        value={planProfessionalId}
                                        onChange={(e) => setPlanProfessionalId(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="">Selecione o profissional...</option>
                                        {professionals.map(prof => (
                                            <option key={prof.id} value={prof.id}>
                                                {prof.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Linha 4: 3 colunas — Forma, Status, Data Pagto (retroativa) */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <div className="flex items-center justify-between gap-1 mb-1.5">
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                                            Forma Pagamento
                                        </label>
                                        {planPaymentStatus !== 'pending' && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const next = !planUseSplitPayment;
                                                    setPlanUseSplitPayment(next);
                                                    if (next) {
                                                        const targetTotal = planPaymentStatus === 'partial' && planAmountPaidNow > 0
                                                            ? planAmountPaidNow
                                                            : Number(planTotalPaid || 0);
                                                        setPlanPaymentSplits([
                                                            { paymentMethod: planPaymentMethod || 'dinheiro', amount: 0 },
                                                            { paymentMethod: planPaymentMethod === 'pix' ? 'dinheiro' : 'pix', amount: targetTotal }
                                                        ]);
                                                    }
                                                }}
                                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border transition-colors cursor-pointer ${
                                                    planUseSplitPayment
                                                        ? 'bg-blue-600 text-white border-blue-600'
                                                        : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                                }`}
                                            >
                                                {planUseSplitPayment ? 'Usar 1 forma' : '+ Dividir forma'}
                                            </button>
                                        )}
                                    </div>
                                    {planUseSplitPayment && planPaymentStatus !== 'pending' ? (
                                        <div className="w-full px-3 py-2 bg-blue-50/70 border border-blue-200 rounded-xl text-xs font-bold text-blue-800">
                                            Múltiplas formas ({planPaymentSplits.length})
                                        </div>
                                    ) : (
                                        <select
                                            value={planPaymentMethod}
                                            onChange={(e) => setPlanPaymentMethod(e.target.value)}
                                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                        >
                                            <option value="pix">PIX</option>
                                            <option value="boleto">Boleto</option>
                                            <option value="cartao_credito">Cartão de Crédito</option>
                                            <option value="cartao_debito">Cartão de Débito</option>
                                            <option value="dinheiro">Dinheiro</option>
                                            <option value="ted">Transferência / TED</option>
                                            <option value="convenio">Convênio</option>
                                            <option value="cheque">Cheque</option>
                                        </select>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Status Pagamento
                                    </label>
                                    <select
                                        value={planPaymentStatus}
                                        onChange={(e) => {
                                            const next = e.target.value as 'paid' | 'partial' | 'pending';
                                            setPlanPaymentStatus(next);
                                            if (next === 'partial' && planAmountPaidNow === 0 && planTotalPaid > 0) {
                                                setPlanAmountPaidNow(Number((planTotalPaid / 2).toFixed(2)));
                                            }
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="paid">Confirmado / Pago (Integral)</option>
                                        <option value="partial">Pago Parcial (Saldo Devedor)</option>
                                        <option value="pending">Pendente / A Cobrar</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data Pagto (retroativa)
                                    </label>
                                    <input
                                        type="date"
                                        disabled={planPaymentStatus === 'pending'}
                                        required={planPaymentStatus !== 'pending'}
                                        value={planPaymentDate}
                                        onChange={(e) => setPlanPaymentDate(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer disabled:opacity-45"
                                    />
                                </div>
                            </div>

                            {planUseSplitPayment && planPaymentStatus !== 'pending' && (() => {
                                const splitsTotal = Number(planPaymentSplits.reduce((acc, s) => acc + Number(s.amount || 0), 0).toFixed(2));
                                const totalPlan = Number(planTotalPaid || 0);
                                const diff = Number((totalPlan - splitsTotal).toFixed(2));
                                return (
                                    <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wide">
                                                Pagamento Combinado (Múltiplas Formas)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setPlanPaymentSplits(prev => [...prev, { paymentMethod: 'pix', amount: Math.max(0, diff) }])}
                                                className="px-2 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                                            >
                                                + Adicionar forma
                                            </button>
                                        </div>

                                        <div className="space-y-2">
                                            {planPaymentSplits.map((split, idx) => (
                                                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                                    <select
                                                        value={split.paymentMethod}
                                                        onChange={(e) => {
                                                            const next = planPaymentSplits.map((item, i) => i === idx ? { ...item, paymentMethod: e.target.value } : item);
                                                            setPlanPaymentSplits(next);
                                                        }}
                                                        className="col-span-6 px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                                    >
                                                        <option value="dinheiro">Dinheiro</option>
                                                        <option value="pix">PIX</option>
                                                        <option value="cartao_credito">Cartão de Crédito</option>
                                                        <option value="cartao_debito">Cartão de Débito</option>
                                                        <option value="boleto">Boleto</option>
                                                        <option value="ted">Transferência / TED</option>
                                                        <option value="convenio">Convênio</option>
                                                        <option value="cheque">Cheque</option>
                                                    </select>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step="0.01"
                                                        placeholder="0,00"
                                                        value={split.amount === 0 ? '' : String(split.amount)}
                                                        onChange={(e) => {
                                                            const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                                                            const next = planPaymentSplits.map((item, i) => i === idx ? { ...item, amount: val } : item);
                                                            // Se há exatamente 2 linhas e editou a 1ª em pagamento integral, completa a 2ª automaticamente
                                                            if (idx === 0 && next.length === 2 && planPaymentStatus === 'paid' && totalPlan > 0) {
                                                                next[1] = { ...next[1], amount: Math.max(0, Number((totalPlan - val).toFixed(2))) };
                                                            }
                                                            setPlanPaymentSplits(next);
                                                        }}
                                                        className="col-span-5 px-3 py-2 bg-white border border-blue-200 rounded-lg text-xs font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={planPaymentSplits.length <= 2}
                                                        onClick={() => setPlanPaymentSplits(prev => prev.filter((_, i) => i !== idx))}
                                                        className="col-span-1 p-1.5 text-red-500 hover:bg-red-50 rounded-lg flex justify-center disabled:opacity-30 cursor-pointer"
                                                        title="Remover forma"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-blue-200/70 text-[11px]">
                                            <span className="font-semibold text-slate-700">
                                                Soma paga agora:{' '}
                                                <strong className="font-mono text-emerald-700">
                                                    R$ {splitsTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                </strong>
                                            </span>
                                            {planPaymentStatus === 'paid' ? (
                                                Math.abs(diff) <= 0.01 ? (
                                                    <span className="font-bold text-emerald-700">Total conferido</span>
                                                ) : (
                                                    <span className="font-bold text-amber-700">
                                                        {diff > 0
                                                            ? `Faltam R$ ${diff.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                                            : `Excede R$ ${Math.abs(diff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
                                                    </span>
                                                )
                                            ) : (
                                                <span className="font-bold text-red-600">
                                                    Saldo Devedor: R$ {Math.max(0, diff).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {!planUseSplitPayment && planPaymentStatus === 'partial' && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-amber-50/80 p-3.5 rounded-xl border border-amber-200">
                                    <div>
                                        <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wide mb-1">
                                            Valor Pago Agora (Entrada) R$ *
                                        </label>
                                        <input
                                            type="number"
                                            min={0.01}
                                            max={planTotalPaid > 0 ? planTotalPaid : undefined}
                                            step="0.01"
                                            required
                                            placeholder="0.00"
                                            value={planAmountPaidNow === 0 ? '' : String(planAmountPaidNow)}
                                            onChange={(e) => setPlanAmountPaidNow(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                            className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-amber-500"
                                        />
                                    </div>
                                    <div className="bg-white/80 px-3 py-2 rounded-lg border border-amber-200">
                                        <span className="block text-[10px] font-bold uppercase text-amber-700">Saldo Devedor Restante</span>
                                        <span className="text-sm font-mono font-bold text-red-600">
                                            R$ {Math.max(0, Number(planTotalPaid || 0) - Number(planAmountPaidNow || 0)).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-amber-900 leading-snug">
                                        Apenas o <strong>valor pago agora</strong> entra no caixa hoje. O restante fica em <strong>Saldo Devedor</strong> para abater quando o paciente acertar.
                                    </p>
                                </div>
                            )}

                            {planPaymentStatus === 'paid' && planPaymentMethod === 'cartao_credito' && (
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-1">
                                            Parcelas no Cartão
                                        </label>
                                        <select
                                            value={planInstallments}
                                            onChange={(e) => setPlanInstallments(Number(e.target.value))}
                                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                        >
                                            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                                                <option key={n} value={n}>
                                                    {n === 1 ? 'À vista (1x)' : `${n}x no cartão`}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {planInstallments > 1 && (
                                        <label className="md:col-span-3 inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 pt-4">
                                            <input
                                                type="checkbox"
                                                checked={planSplitMonthly}
                                                onChange={(e) => setPlanSplitMonthly(e.target.checked)}
                                                className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                                            />
                                            <span>
                                                Dividir no caixa em {planInstallments} parcelas mensais (desmarcado = lança valor total na data da venda)
                                            </span>
                                        </label>
                                    )}
                                </div>
                            )}

                            {/* Informações adicionais */}
                            <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-100 text-[11px] text-blue-800 space-y-1">
                                <p className="font-semibold flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                                    Integração Financeira &amp; Regra de Reposição / Atestado:
                                </p>
                                <span className="block">Ao confirmar o plano como Pago, o valor entra automaticamente no caixa da clínica. Faltas com atestado ou recesso não consomem saldo; o check-in e os alertas de renovação acompanham sempre as sessões restantes.</span>
                            </div>

                            {/* Footer Buttons */}
                            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    disabled={savingPlan}
                                    onClick={() => setIsPlanModalOpen(false)}
                                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPlan}
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    {savingPlan ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Salvando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-4 h-4" />
                                            <span>Salvar e Lançar Plano</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Editar Pacote / Plano Contratado — Widescreen 4 colunas */}
            {isEditPlanModalOpen && editingPlan && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn">
                    <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]">
                        {/* Modal Header */}
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                    <Edit2 className="w-4 h-4 text-blue-600" />
                                    Editar Pacote Contratado
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Paciente: <strong className="text-slate-800">{patient.name}</strong>
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={savingEditPlan}
                                onClick={() => {
                                    setIsEditPlanModalOpen(false);
                                    setEditingPlan(null);
                                }}
                                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Form — 4 colunas */}
                        <form onSubmit={handleSaveEditPlan} className="p-6 space-y-4 overflow-y-auto">
                            {/* Linha 1: Modelo Cadastrado + Nome do Pacote */}
                            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Trocar por Modelo Cadastrado
                                    </label>
                                    <PlanTemplateCombobox
                                        templates={planTemplates}
                                        specialties={specialties}
                                        unitId={patient.unitId}
                                        resetAfterSelect
                                        placeholder="Buscar por nome ou valor..."
                                        onSelect={(_id, tmpl) => {
                                            if (!tmpl) return;
                                            setEditPlanName(tmpl.name);
                                            if (Array.isArray(tmpl.modalityQuotas) && tmpl.modalityQuotas.length > 0) {
                                                const freshQuotas = tmpl.modalityQuotas.map(q => ({
                                                    modality: q.modality,
                                                    totalSessions: Number(q.totalSessions || 0),
                                                    remainingSessions: Number(q.totalSessions || 0),
                                                    allocatedValue: q.allocatedValue
                                                }));
                                                setEditPlanIsCombo(true);
                                                setEditPlanModalityQuotas(freshQuotas);
                                                syncComboTotals(freshQuotas, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                            } else {
                                                setEditPlanIsCombo(false);
                                                setEditPlanModalityQuotas([]);
                                                setEditPlanTotalSessions(tmpl.sessions || 8);
                                            }
                                            if (tmpl.price) setEditPlanPrice(Number(tmpl.price));
                                        }}
                                    />
                                </div>

                                <div className="md:col-span-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Nome do Pacote / Modalidade *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={editPlanName}
                                        onChange={(e) => setEditPlanName(e.target.value)}
                                        className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                                        placeholder="Ex: Fisioterapia Traumato (10S), Pilates 2x/Semana"
                                    />
                                </div>
                            </div>

                            {/* Toggle Plano Combo (múltiplas modalidades) na Edição */}
                            <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-xl p-3.5 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-indigo-900">
                                        <input
                                            type="checkbox"
                                            checked={editPlanIsCombo}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setEditPlanIsCombo(checked);
                                                if (checked && editPlanModalityQuotas.length === 0) {
                                                    const initial: PlanModalityQuota[] = [
                                                        { modality: '', totalSessions: 0, remainingSessions: 0 }
                                                    ];
                                                    setEditPlanModalityQuotas(initial);
                                                    syncComboTotals(initial, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                                }
                                            }}
                                            className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                                        />
                                        <span>Plano Combo (múltiplas modalidades com saldo separado)</span>
                                    </label>
                                    {editPlanIsCombo && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = [...editPlanModalityQuotas, { modality: '', totalSessions: 0, remainingSessions: 0 }];
                                                setEditPlanModalityQuotas(next);
                                                syncComboTotals(next, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                            }}
                                            className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
                                        >
                                            + Modalidade
                                        </button>
                                    )}
                                </div>

                                {editPlanIsCombo && (
                                    <div className="space-y-2">
                                        <div className="hidden sm:grid sm:grid-cols-12 gap-2 text-[10px] font-bold uppercase text-indigo-700 px-1">
                                            <span className="sm:col-span-5">Modalidade</span>
                                            <span className="sm:col-span-2">Total</span>
                                            <span className="sm:col-span-2">Restantes</span>
                                            <span className="sm:col-span-2">Valor R$ (opc.)</span>
                                            <span className="sm:col-span-1"></span>
                                        </div>
                                        {editPlanModalityQuotas.map((q, idx) => (
                                            <div key={idx} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center bg-white/60 sm:bg-transparent p-2 sm:p-0 rounded-lg sm:rounded-none border border-indigo-100 sm:border-0">
                                                <select
                                                    value={q.modality}
                                                    onChange={(e) => {
                                                        const next = editPlanModalityQuotas.map((item, i) => i === idx ? { ...item, modality: e.target.value } : item);
                                                        setEditPlanModalityQuotas(next);
                                                    }}
                                                    className="col-span-2 sm:col-span-5 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                >
                                                    <option value="">Selecione a modalidade...</option>
                                                    {Array.from(new Set([...modalityOptions, q.modality].filter(Boolean))).map(opt => (
                                                        <option key={opt} value={opt}>{opt}</option>
                                                    ))}
                                                </select>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={q.totalSessions}
                                                    onChange={(e) => {
                                                        const val = Math.max(1, Number(e.target.value) || 0);
                                                        const next = editPlanModalityQuotas.map((item, i) => {
                                                            if (i !== idx) return item;
                                                            return { ...item, totalSessions: val, remainingSessions: Math.min(val, item.remainingSessions) };
                                                        });
                                                        setEditPlanModalityQuotas(next);
                                                        syncComboTotals(next, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    max={q.totalSessions}
                                                    value={q.remainingSessions}
                                                    onChange={(e) => {
                                                        const val = Math.max(0, Math.min(q.totalSessions, Number(e.target.value) || 0));
                                                        const next = editPlanModalityQuotas.map((item, i) => i === idx ? { ...item, remainingSessions: val } : item);
                                                        setEditPlanModalityQuotas(next);
                                                        syncComboTotals(next, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-blue-600"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    step="0.01"
                                                    placeholder="Auto"
                                                    value={q.allocatedValue ?? ''}
                                                    onChange={(e) => {
                                                        const raw = e.target.value;
                                                        const next = editPlanModalityQuotas.map((item, i) => i === idx ? { ...item, allocatedValue: raw === '' ? undefined : Math.max(0, Number(raw)) } : item);
                                                        setEditPlanModalityQuotas(next);
                                                    }}
                                                    className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-mono text-slate-900"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const next = editPlanModalityQuotas.filter((_, i) => i !== idx);
                                                        setEditPlanModalityQuotas(next);
                                                        syncComboTotals(next, setEditPlanTotalSessions, setEditPlanRemainingSessions);
                                                    }}
                                                    className="col-span-1 p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                                                    title="Remover modalidade"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Linha 2: 4 colunas — Total, Já Realizadas, Saldo Restante, Valor (sem zero à esquerda) */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Total Sessões *
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        disabled={editPlanIsCombo}
                                        placeholder="0"
                                        value={editPlanTotalSessions === 0 ? '' : String(editPlanTotalSessions)}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const val = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
                                            const nextRem = Math.min(val, editPlanRemainingSessions);
                                            setEditPlanTotalSessions(val);
                                            setEditPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(editPlanStartDate, val, nextRem, editPlanWeeklyFreq, setEditPlanExpiresAt, editPlanName, setEditPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Já Realizadas
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={editPlanTotalSessions}
                                        disabled={editPlanIsCombo}
                                        placeholder="0"
                                        value={(() => {
                                            const done = Math.max(0, editPlanTotalSessions - editPlanRemainingSessions);
                                            return done === 0 ? '' : String(done);
                                        })()}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const done = raw === '' ? 0 : Math.max(0, Math.min(editPlanTotalSessions, parseInt(raw, 10) || 0));
                                            const nextRem = Math.max(0, editPlanTotalSessions - done);
                                            setEditPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(editPlanStartDate, editPlanTotalSessions, nextRem, editPlanWeeklyFreq, setEditPlanExpiresAt, editPlanName, setEditPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-emerald-700 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Saldo Restante
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={editPlanTotalSessions}
                                        disabled={editPlanIsCombo}
                                        placeholder="0"
                                        value={editPlanRemainingSessions === 0 ? '' : String(editPlanRemainingSessions)}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/^0+(?=\d)/, '');
                                            const nextRem = raw === '' ? 0 : Math.max(0, Math.min(editPlanTotalSessions, parseInt(raw, 10) || 0));
                                            setEditPlanRemainingSessions(nextRem);
                                            recomputePlanExpiry(editPlanStartDate, editPlanTotalSessions, nextRem, editPlanWeeklyFreq, setEditPlanExpiresAt, editPlanName, setEditPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-blue-600 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs disabled:bg-slate-100 disabled:text-slate-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Valor Total R$
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        placeholder="0.00"
                                        value={editPlanPrice === 0 ? '' : String(editPlanPrice)}
                                        onChange={(e) => setEditPlanPrice(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-mono font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                                    />
                                </div>
                            </div>

                            {/* Linha 3: 4 colunas — Frequência (recalcular), Início, Validade + Prorrogação, Profissional */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Recalcular Validade
                                    </label>
                                    <select
                                        value={editPlanWeeklyFreq}
                                        onChange={(e) => {
                                            const freq = e.target.value as WeeklyFrequencyOption;
                                            setEditPlanWeeklyFreq(freq);
                                            recomputePlanExpiry(editPlanStartDate, editPlanTotalSessions, editPlanRemainingSessions, freq, setEditPlanExpiresAt, editPlanName, setEditPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="manual">Manter atual / Manual</option>
                                        <option value="0">Avulsa / 1 dia</option>
                                        <option value="1">1x na semana</option>
                                        <option value="2">2x na semana</option>
                                        <option value="3">3x na semana</option>
                                        <option value="4">4x na semana</option>
                                        <option value="5">5x na semana</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data de Referência
                                    </label>
                                    <input
                                        type="date"
                                        value={editPlanStartDate}
                                        onChange={(e) => {
                                            const start = e.target.value;
                                            setEditPlanStartDate(start);
                                            recomputePlanExpiry(start, editPlanTotalSessions, editPlanRemainingSessions, editPlanWeeklyFreq, setEditPlanExpiresAt, editPlanName, setEditPlanExpiryExplanation);
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data de Validade
                                    </label>
                                    <input
                                        type="date"
                                        value={editPlanExpiresAt}
                                        onChange={(e) => {
                                            setEditPlanExpiresAt(e.target.value);
                                            setEditPlanWeeklyFreq('manual');
                                            setEditPlanExpiryExplanation('');
                                        }}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <div className="flex items-center gap-1 mt-1">
                                        {[7, 15, 30].map(days => (
                                            <button
                                                key={days}
                                                type="button"
                                                onClick={() => {
                                                    const todayIso = getLocalTodayIso();
                                                    const base = editPlanExpiresAt && editPlanExpiresAt >= todayIso ? editPlanExpiresAt : todayIso;
                                                    const next = addDaysToIso(base, days);
                                                    setEditPlanExpiresAt(next);
                                                    setEditPlanWeeklyFreq('manual');
                                                    setEditPlanExpiryExplanation(`Prorrogado em +${days} dias → ${formatIsoToBr(next)}`);
                                                }}
                                                className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded cursor-pointer"
                                                title={`Prorrogar em +${days} dias (atestado / recesso)`}
                                            >
                                                +{days}d
                                            </button>
                                        ))}
                                    </div>
                                    {editPlanExpiryExplanation && (
                                        <span className="text-[10px] text-emerald-700 font-medium block mt-0.5 leading-snug">
                                            {editPlanExpiryExplanation}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Profissional Responsável *
                                    </label>
                                    <select
                                        required
                                        value={editPlanProfessionalId}
                                        onChange={(e) => setEditPlanProfessionalId(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="">Selecione o profissional...</option>
                                        {professionals.map(prof => (
                                            <option key={prof.id} value={prof.id}>
                                                {prof.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Linha 4: 3 colunas — Forma, Status, Data Pagto (retroativa) */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Forma Pagamento
                                    </label>
                                    <select
                                        value={editPlanPaymentMethod}
                                        onChange={(e) => setEditPlanPaymentMethod(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="pix">PIX</option>
                                        <option value="boleto">Boleto</option>
                                        <option value="cartao_credito">Cartão de Crédito</option>
                                        <option value="cartao_debito">Cartão de Débito</option>
                                        <option value="dinheiro">Dinheiro</option>
                                        <option value="ted">Transferência / TED</option>
                                        <option value="convenio">Convênio</option>
                                        <option value="cheque">Cheque</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Status Pagamento
                                    </label>
                                    <select
                                        value={editPlanPaymentStatus}
                                        onChange={(e) => setEditPlanPaymentStatus(e.target.value as any)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                    >
                                        <option value="paid">Confirmado / Pago</option>
                                        <option value="pending">Pendente / A Cobrar</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data Pagto (retroativa)
                                    </label>
                                    <input
                                        type="date"
                                        disabled={editPlanPaymentStatus !== 'paid'}
                                        required={editPlanPaymentStatus === 'paid'}
                                        value={editPlanPaymentDate}
                                        onChange={(e) => setEditPlanPaymentDate(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer disabled:opacity-45"
                                    />
                                </div>
                            </div>

                            {editPlanPaymentStatus === 'paid' && editPlanPaymentMethod === 'cartao_credito' && (
                                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center bg-slate-50 p-3 rounded-xl border border-slate-200">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-1">
                                            Parcelas no Cartão
                                        </label>
                                        <select
                                            value={editPlanInstallments}
                                            onChange={(e) => setEditPlanInstallments(Number(e.target.value))}
                                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                        >
                                            {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                                                <option key={n} value={n}>
                                                    {n === 1 ? 'À vista (1x)' : `${n}x no cartão`}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {editPlanInstallments > 1 && (
                                        <label className="md:col-span-3 inline-flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-700 pt-4">
                                            <input
                                                type="checkbox"
                                                checked={editPlanSplitMonthly}
                                                onChange={(e) => setEditPlanSplitMonthly(e.target.checked)}
                                                className="w-4 h-4 rounded text-blue-600 cursor-pointer"
                                            />
                                            <span>
                                                Dividir no caixa em {editPlanInstallments} parcelas mensais (desmarcado = lança valor total na data da venda)
                                            </span>
                                        </label>
                                    )}
                                </div>
                            )}

                            {/* Informações adicionais */}
                            <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-100 text-[11px] text-blue-800 space-y-1">
                                <p className="font-semibold flex items-center gap-1.5">
                                    <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                                    Integração com o Financeiro da Clínica:
                                </p>
                                <p>
                                    Se o status for <strong>Confirmado / Pago</strong>, a receita correspondente deste pacote com o profissional selecionado é lançada no fluxo de caixa da clínica. Se marcado como <strong>Pendente</strong>, a receita correspondente é retirada do caixa.
                                </p>
                            </div>

                            {/* Footer Buttons */}
                            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    disabled={savingEditPlan}
                                    onClick={() => {
                                        setIsEditPlanModalOpen(false);
                                        setEditingPlan(null);
                                    }}
                                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingEditPlan}
                                    className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    {savingEditPlan ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Salvando...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-4 h-4" />
                                            <span>Salvar Alterações</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal: Abater Saldo Devedor / Receber Pagamento Parcial */}
            {abateModalPlan && (() => {
                const total = Number(abateModalPlan.total_paid || 0);
                const paid = abateModalPlan.amount_paid !== undefined && abateModalPlan.amount_paid !== null
                    ? Number(abateModalPlan.amount_paid)
                    : (abateModalPlan.payment_status === 'paid' ? total : 0);
                const debt = Math.max(0, Number((total - paid).toFixed(2)));
                const afterAbate = Math.max(0, Number((debt - Number(abateAmount || 0)).toFixed(2)));
                const history: any[] = Array.isArray(abateModalPlan.payment_history) ? abateModalPlan.payment_history : [];

                return (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
                        <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-fade-in">
                            <div className="px-6 py-4 bg-emerald-50/70 border-b border-emerald-100 flex items-center justify-between">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                        <DollarSign className="w-4 h-4 text-emerald-600" />
                                        Abater Saldo Devedor
                                    </h3>
                                    <p className="text-xs text-slate-600 mt-0.5">
                                        {abateModalPlan.name} • {patient.name}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setAbateModalPlan(null)}
                                    className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-white cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleConfirmAbatePayment} className="p-6 space-y-4">
                                <div className="grid grid-cols-3 gap-2.5 text-center">
                                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                        <span className="block text-[10px] font-bold uppercase text-slate-400">Valor Pacote</span>
                                        <span className="text-sm font-mono font-bold text-slate-900">
                                            R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                                        <span className="block text-[10px] font-bold uppercase text-emerald-700">Já Pago</span>
                                        <span className="text-sm font-mono font-bold text-emerald-700">
                                            R$ {paid.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200">
                                        <span className="block text-[10px] font-bold uppercase text-red-600">Saldo Devedor</span>
                                        <span className="text-sm font-mono font-bold text-red-600">
                                            R$ {debt.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                </div>

                                {history.length > 0 && (
                                    <div className="bg-slate-50 rounded-xl p-3 border border-slate-200/80 space-y-1.5">
                                        <span className="text-[10px] font-bold uppercase text-slate-500 block">
                                            Pagamentos já registrados ({history.length})
                                        </span>
                                        <div className="space-y-1 max-h-24 overflow-y-auto">
                                            {history.map((h: any, idx: number) => (
                                                <div key={h.id || idx} className="flex items-center justify-between text-[11px] text-slate-700">
                                                    <span>
                                                        {formatIsoToBr(h.date)} • <strong className="uppercase">{h.paymentMethod}</strong>
                                                        {h.notes ? ` (${h.notes})` : ''}
                                                    </span>
                                                    <span className="font-mono font-bold text-emerald-700">
                                                        R$ {Number(h.amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-bold text-slate-700 uppercase">Pagamento</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const next = !abateUseSplitPayment;
                                                setAbateUseSplitPayment(next);
                                                if (next) {
                                                    setAbatePaymentSplits([
                                                        { paymentMethod: 'dinheiro', amount: 0 },
                                                        { paymentMethod: 'pix', amount: debt }
                                                    ]);
                                                }
                                            }}
                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border transition-colors cursor-pointer ${
                                                abateUseSplitPayment
                                                    ? 'bg-blue-600 text-white border-blue-600'
                                                    : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                                            }`}
                                        >
                                            {abateUseSplitPayment ? 'Usar 1 forma' : '+ Dividir forma'}
                                        </button>
                                    </div>

                                    {abateUseSplitPayment ? (
                                        <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3 space-y-2">
                                            {abatePaymentSplits.map((split, idx) => (
                                                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                                    <select
                                                        value={split.paymentMethod}
                                                        onChange={(e) => setAbatePaymentSplits(prev => prev.map((it, i) => i === idx ? { ...it, paymentMethod: e.target.value } : it))}
                                                        className="col-span-6 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs font-semibold text-slate-900"
                                                    >
                                                        <option value="dinheiro">Dinheiro</option>
                                                        <option value="pix">PIX</option>
                                                        <option value="cartao_credito">Cartão de Crédito</option>
                                                        <option value="cartao_debito">Cartão de Débito</option>
                                                        <option value="boleto">Boleto</option>
                                                        <option value="ted">Transferência / TED</option>
                                                        <option value="convenio">Convênio</option>
                                                        <option value="cheque">Cheque</option>
                                                    </select>
                                                    <input
                                                        type="number"
                                                        min={0}
                                                        step="0.01"
                                                        placeholder="0,00"
                                                        value={split.amount === 0 ? '' : String(split.amount)}
                                                        onChange={(e) => {
                                                            const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                                                            setAbatePaymentSplits(prev => {
                                                                const next = prev.map((it, i) => i === idx ? { ...it, amount: val } : it);
                                                                if (idx === 0 && next.length === 2) {
                                                                    next[1] = { ...next[1], amount: Math.max(0, Number((debt - val).toFixed(2))) };
                                                                }
                                                                return next;
                                                            });
                                                        }}
                                                        className="col-span-5 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs font-mono font-bold text-slate-900"
                                                    />
                                                    <button
                                                        type="button"
                                                        disabled={abatePaymentSplits.length <= 2}
                                                        onClick={() => setAbatePaymentSplits(prev => prev.filter((_, i) => i !== idx))}
                                                        className="col-span-1 p-1 text-red-500 hover:bg-red-50 rounded disabled:opacity-30 cursor-pointer flex justify-center"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            ))}
                                            <div className="flex items-center justify-between pt-1.5 border-t border-blue-200/70 text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={() => setAbatePaymentSplits(prev => [...prev, { paymentMethod: 'pix', amount: 0 }])}
                                                    className="text-blue-700 font-bold hover:underline cursor-pointer"
                                                >
                                                    + Adicionar forma
                                                </button>
                                                <span className="font-mono font-bold text-emerald-700">
                                                    Total: R$ {abatePaymentSplits.reduce((s, it) => s + Number(it.amount || 0), 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                                                    Valor a Abater Agora (R$) *
                                                </label>
                                                <input
                                                    type="number"
                                                    min={0.01}
                                                    max={debt}
                                                    step="0.01"
                                                    required
                                                    placeholder="0,00"
                                                    value={abateAmount === 0 ? '' : String(abateAmount)}
                                                    onChange={(e) => setAbateAmount(e.target.value === '' ? 0 : Math.max(0, Number(e.target.value)))}
                                                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                                                />
                                                <span className="text-[10px] font-semibold block mt-1 text-slate-500">
                                                    {afterAbate <= 0.009
                                                        ? 'Quita 100% do saldo devedor.'
                                                        : `Restará R$ ${afterAbate.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} em aberto.`}
                                                </span>
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                                                    Forma de Pagamento
                                                </label>
                                                <select
                                                    value={abateMethod}
                                                    onChange={(e) => setAbateMethod(e.target.value)}
                                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                                                >
                                                    <option value="pix">PIX</option>
                                                    <option value="boleto">Boleto</option>
                                                    <option value="cartao_credito">Cartão de Crédito</option>
                                                    <option value="cartao_debito">Cartão de Débito</option>
                                                    <option value="dinheiro">Dinheiro</option>
                                                    <option value="ted">Transferência / TED</option>
                                                    <option value="convenio">Convênio</option>
                                                    <option value="cheque">Cheque</option>
                                                </select>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                                            Data do Recebimento
                                        </label>
                                        <input
                                            type="date"
                                            required
                                            value={abateDate}
                                            onChange={(e) => setAbateDate(e.target.value)}
                                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-700 uppercase mb-1">
                                            Observação (opcional)
                                        </label>
                                        <input
                                            type="text"
                                            placeholder="Ex.: 2ª parcela / acerto 15 dias"
                                            value={abateNotes}
                                            onChange={(e) => setAbateNotes(e.target.value)}
                                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-500"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                                    <button
                                        type="button"
                                        disabled={savingAbate}
                                        onClick={() => setAbateModalPlan(null)}
                                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={savingAbate}
                                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <Check className="w-4 h-4" />
                                        {savingAbate ? 'Salvando...' : 'Confirmar Abatimento'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                );
            })()}
        </div>
    );
};
