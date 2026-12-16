import React, { useState, useMemo } from 'react';
import {
    Users, Calendar, Clock, DollarSign, Package, CheckCircle2,
    AlertCircle, Sparkles, Plus, Trash2, Edit3, ArrowRight,
    TrendingUp, ShieldCheck, Download, Share2, Award, Percent,
    FileText, HelpCircle, ChevronRight, ChevronDown, Check,
    AlertTriangle, Layers, Info
} from 'lucide-react';
import { Professional, Patient, Session, EmployeeAdvance, PlanTemplate } from '../types';
import type { ClientAttendanceRecord, ServiceGroupRecord, EvaluationRecord, PaymentAuditPackage } from '../src/types/financial';
import { formatDateBR } from './Financial';
import {
    resolveSessionPrice,
    findProfessionalServiceRule,
    isDummyParticularPlan
} from '../src/utils/financialCalculations';
import toast from 'react-hot-toast';

interface FinancialClientGroupingProps {
    professional: Professional;
    sessions: Session[];
    patients: Patient[];
    advances: EmployeeAdvance[];
    periodStart: string;
    periodEnd: string;
    packages?: PaymentAuditPackage[];
    planTemplates?: PlanTemplate[];
    onAddAdvance?: () => void;
    onDeleteAdvance?: (advanceId: string) => void;
    onExportReport?: () => void;
    onSessionClick?: (session: Session) => void;
    onSavePayroll?: (summary: any) => void;
    onEditClientPackage?: (patientId: string) => void;
}

export const FinancialClientGrouping: React.FC<FinancialClientGroupingProps> = ({
    professional,
    sessions,
    patients,
    advances,
    periodStart,
    periodEnd,
    packages,
    planTemplates = [],
    onAddAdvance,
    onDeleteAdvance,
    onExportReport,
    onSessionClick,
    onSavePayroll,
    onEditClientPackage
}) => {
    // Alíquotas de comissão por modalidade em tempo real (permite ajuste manual)
    const [commissionOverrides, setCommissionOverrides] = useState<Record<string, number>>({});

    // Edição inline pontual de mensalidade, sessão ou repasse por paciente
    const [customClientPrices, setCustomClientPrices] = useState<Record<string, {
        monthlyPrice?: number;
        sessionPrice?: number;
        commissionRate?: number;
        customCommissionAmount?: number;
    }>>({});

    // Proventos fixos e coordenação lidos exclusivamente do banco (zero hardcode por nome)
    const [fixedSalary, setFixedSalary] = useState<number>(() => professional.baseSalary || 0);
    const [coordinationBonus, setCoordinationBonus] = useState<number>(() => {
        const coordService = professional.services?.find(s => s.serviceName.toLowerCase().includes('coord'));
        return coordService?.commissionValue || 0;
    });

    // Helper estritamente baseado em professional_services (zero percentuais chutados e zero hourlyRate usado como %)
    const getServiceCommissionInfo = (serviceName: string): { rate: number; missingRule: boolean } => {
        if (commissionOverrides[serviceName] !== undefined) {
            return { rate: commissionOverrides[serviceName], missingRule: false };
        }
        const found = findProfessionalServiceRule(professional, serviceName);
        if (found && found.commissionType === 'percentage') {
            return { rate: Number(found.commissionValue || 0), missingRule: false };
        }
        if (professional.contractType === 'socio') {
            return { rate: 100, missingRule: false };
        }
        return { rate: 0, missingRule: true };
    };

    const pendingAdvances = useMemo(
        () => advances.filter(a => a.status === 'pending'),
        [advances]
    );

    // 1. Agrupar sessões válidas (nunca contar Cancelada/Falta sem isLateCancellation) em Modalidades e Clientes
    const { serviceGroups, evaluationItems, totalAdvancesSum, hasMissingCommissionRules } = useMemo(() => {
        const groupsMap = new Map<string, Map<string, Session[]>>();
        const evals: EvaluationRecord[] = [];
        let missingRulesFlag = false;

        const validSessions = sessions.filter(s =>
            s.isLateCancellation === true ||
            (s.status !== 'Cancelada' && s.status !== 'Falta')
        );

        validSessions.forEach(s => {
            const pat = patients.find(p => p.id === s.patientId);
            const isEvaluation = (s.type || '').toLowerCase().includes('avalia');
            if (isEvaluation) {
                const { rate: evalRate, missingRule } = getServiceCommissionInfo(s.type || 'Avaliação');
                if (missingRule) missingRulesFlag = true;
                const price = resolveSessionPrice({ session: s, prof: professional, patient: pat, planTemplates });
                const commEarned = Math.round(((price * evalRate) / 100) * 100) / 100;
                evals.push({
                    sessionId: s.id,
                    patientId: s.patientId,
                    patientName: pat?.name || 'Paciente',
                    date: s.date,
                    price,
                    commissionRate: evalRate,
                    commissionEarned: commEarned,
                    clinicRetained: Math.max(0, price - commEarned)
                });
                return;
            }

            const serviceName = s.type || 'Sem procedimento';
            if (!groupsMap.has(serviceName)) {
                groupsMap.set(serviceName, new Map<string, Session[]>());
            }
            const clientMap = groupsMap.get(serviceName)!;
            const patId = s.patientId || 'unknown';
            if (!clientMap.has(patId)) {
                clientMap.set(patId, []);
            }
            clientMap.get(patId)!.push(s);
        });

        // Construir ServiceGroupRecord[]
        const builtGroups: ServiceGroupRecord[] = [];

        for (const [serviceName, clientMap] of groupsMap.entries()) {
            const { rate: commRate, missingRule } = getServiceCommissionInfo(serviceName);
            if (missingRule) missingRulesFlag = true;
            const clientsList: ClientAttendanceRecord[] = [];

            for (const [patId, sList] of clientMap.entries()) {
                const pat = patients.find(p => p.id === patId);
                const sortedSessions = [...sList].sort((a, b) => a.date.localeCompare(b.date));
                const dates = sortedSessions.map(s => s.date);
                const attendanceCount = sList.length;

                // Usar pacote e saldo reais do banco (sem fabricar Math.max(attendanceCount, 8))
                const matchingPkg = packages?.find(p => p.patientId === patId);
                const realPlan = pat?.plan && !isDummyParticularPlan(pat.plan) ? pat.plan : undefined;
                const firstSession = sList[0];
                const pkgTotal = matchingPkg?.totalSessions
                    || realPlan?.totalSessions
                    || firstSession.packageTotalSessions
                    || 0;
                const remaining = realPlan?.remainingSessions !== undefined
                    ? Number(realPlan.remainingSessions)
                    : (pkgTotal > 0 ? Math.max(0, pkgTotal - attendanceCount) : 0);

                // Determinar preços reais sem fallbacks hardcoded (R$ 85 / R$ 60)
                const custom = customClientPrices[patId] || {};
                const defaultUnitSessionPrice = matchingPkg && matchingPkg.totalSessions > 0 && matchingPkg.price > 0
                    ? Math.round((matchingPkg.price / matchingPkg.totalSessions) * 100) / 100
                    : resolveSessionPrice({ session: firstSession, prof: professional, patient: pat, planTemplates });
                const sessionPrice = custom.sessionPrice !== undefined ? custom.sessionPrice : defaultUnitSessionPrice;
                const monthlyPrice = custom.monthlyPrice !== undefined
                    ? custom.monthlyPrice
                    : (matchingPkg ? matchingPkg.price : (realPlan?.totalPaid ? Number(realPlan.totalPaid) : (sessionPrice * attendanceCount)));

                const grossTotal = Math.round((attendanceCount * sessionPrice) * 100) / 100;
                const clientRate = custom.commissionRate !== undefined ? custom.commissionRate : commRate;
                const commissionEarned = custom.customCommissionAmount !== undefined
                    ? custom.customCommissionAmount
                    : Math.round(((grossTotal * clientRate) / 100) * 100) / 100;
                const clinicRetained = Math.max(0, Math.round((grossTotal - commissionEarned) * 100) / 100);

                clientsList.push({
                    patientId: patId,
                    patientName: pat?.name || 'Paciente',
                    serviceName,
                    dates,
                    attendanceCount,
                    planName: matchingPkg?.packageName || realPlan?.name || 'Avulso',
                    packageTotalSessions: pkgTotal,
                    packageRemainingSessions: remaining,
                    monthlyPrice,
                    pricePerSession: sessionPrice,
                    grossTotal,
                    commissionRate: clientRate,
                    commissionEarned,
                    clinicRetained,
                    sessionIds: sList.map(s => s.id)
                });
            }

            // Ordenar clientes por nome
            clientsList.sort((a, b) => a.patientName.localeCompare(b.patientName));

            const totalAttendances = clientsList.reduce((acc, c) => acc + c.attendanceCount, 0);
            const totalGross = clientsList.reduce((acc, c) => acc + c.grossTotal, 0);
            const totalCommission = clientsList.reduce((acc, c) => acc + c.commissionEarned, 0);
            const totalClinicRetained = clientsList.reduce((acc, c) => acc + c.clinicRetained, 0);

            builtGroups.push({
                serviceName,
                commissionRate: commRate,
                clients: clientsList,
                totalAttendances,
                totalGross,
                totalCommission,
                totalClinicRetained
            });
        }

        builtGroups.sort((a, b) => b.totalAttendances - a.totalAttendances);

        // Somar exclusivamente vales PENDENTES (evita dedução dupla de vales já 'deducted')
        const advancesSum = pendingAdvances.reduce((acc, a) => acc + Number(a.amount || 0), 0);

        return {
            serviceGroups: builtGroups,
            evaluationItems: evals,
            totalAdvancesSum: advancesSum,
            hasMissingCommissionRules: missingRulesFlag
        };
    }, [sessions, patients, professional, commissionOverrides, customClientPrices, pendingAdvances, packages, planTemplates]);

    // Totais Globais
    const totalProductionGross = useMemo(() => {
        return serviceGroups.reduce((acc, g) => acc + g.totalGross, 0);
    }, [serviceGroups]);

    const totalServiceCommission = useMemo(() => {
        return serviceGroups.reduce((acc, g) => acc + g.totalCommission, 0);
    }, [serviceGroups]);

    const totalClinicMargin = useMemo(() => {
        return serviceGroups.reduce((acc, g) => acc + g.totalClinicRetained, 0);
    }, [serviceGroups]);

    const totalEvaluationsGross = useMemo(() => {
        return evaluationItems.reduce((acc, e) => acc + e.price, 0);
    }, [evaluationItems]);

    const totalEvaluationsCommission = useMemo(() => {
        return evaluationItems.reduce((acc, e) => acc + e.commissionEarned, 0);
    }, [evaluationItems]);

    const totalSessionsCount = useMemo(() => {
        return serviceGroups.reduce((acc, g) => acc + g.totalAttendances, 0) + evaluationItems.length;
    }, [serviceGroups, evaluationItems]);

    // Líquido Final a Receber (Fórmula da Planilha Real)
    // Líquido = Comissões de Serviços + Comissões de Avaliações + Salário Fixo + Coordenação - Vales
    const netAmountToPay = useMemo(() => {
        return Math.max(0, (totalServiceCommission + totalEvaluationsCommission + fixedSalary + coordinationBonus) - totalAdvancesSum);
    }, [totalServiceCommission, totalEvaluationsCommission, fixedSalary, coordinationBonus, totalAdvancesSum]);

    // Atualizar alíquota de comissão da modalidade
    const handleSetServiceCommission = (serviceName: string, rate: number) => {
        setCommissionOverrides(prev => ({ ...prev, [serviceName]: rate }));
        toast.success(`Alíquota de ${serviceName} ajustada para ${rate}%!`);
    };

    return (
        <div className="space-y-5">
            {hasMissingCommissionRules && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                        <strong>Comissão não configurada para um ou mais procedimentos:</strong> os atendimentos sem regra cadastrada em <em>Equipe → Serviços &amp; Comissões</em> aparecem com <strong>0%</strong> (nenhum percentual é chutado). Cadastre a regra na aba Equipe ou ajuste manualmente a alíquota na modalidade abaixo.
                    </div>
                </div>
            )}

            {/* 5 CARDS DE INDICADORES RÁPIDOS - DESIGN CLEAN & MINIMALISTA SAAS */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Produção Bruta</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        R$ {(totalProductionGross + totalEvaluationsGross).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                        {totalSessionsCount} atendimentos no mês
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Repasse Comissões</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-blue-600 mt-0.5">
                        R$ {(totalServiceCommission + totalEvaluationsCommission).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                        Serviços + Avaliações
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Fixo & Coordenação</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                        R$ {(fixedSalary + coordinationBonus).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                        Salário base / Bônus
                    </div>
                </div>

                <div className="bg-white rounded-xl p-3.5 border border-slate-200 shadow-2xs">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Vales Deduzidos</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-600 mt-0.5">
                        - R$ {totalAdvancesSum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                        {pendingAdvances.length} vale(s) pendente(s)
                    </div>
                </div>

                <div className="bg-emerald-50/50 rounded-xl p-3.5 border border-emerald-200 shadow-2xs col-span-2 sm:col-span-1">
                    <div className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider">Líquido a Pagar</div>
                    <div className="text-base sm:text-xl font-black font-mono tabular-nums text-emerald-700 mt-0.5">
                        R$ {netAmountToPay.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </div>
                    <div className="text-[10px] font-medium text-emerald-600 mt-0.5">
                        Valor final fechado
                    </div>
                </div>
            </div>

            {/* BLOCOS POR MODALIDADE / SERVIÇO */}
            {serviceGroups.length > 0 ? (
                serviceGroups.map(group => {
                    return (
                        <div key={group.serviceName} className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                            {/* CABEÇALHO DA MODALIDADE */}
                            <div className="px-5 py-3 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/80">
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h4 className="font-bold text-slate-900 text-sm tracking-tight">{group.serviceName.toUpperCase()}</h4>
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                                            {group.clients.length} Clientes • {group.totalAttendances} Aulas
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                                        Faturado: <strong className="text-slate-800 font-bold">R$ {group.totalGross.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> • Repasse ({group.commissionRate}%): <strong className="text-blue-600 font-bold">R$ {group.totalCommission.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> • Margem Clínica: <span className="text-slate-500 font-medium">R$ {group.totalClinicRetained.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                                    </p>
                                </div>

                                {/* SELETOR DE COMISSÃO DA MODALIDADE (VALOR LIVRE + BOTÕES RÁPIDOS) */}
                                <div className="flex items-center gap-2 bg-white px-2 py-1 rounded-lg border border-slate-200 shadow-2xs">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Comissão:</span>

                                    {/* Input de Valor Livre (Arbitrário) */}
                                    <div className="flex items-center bg-slate-50 border border-slate-300 rounded px-1.5 py-0.5 focus-within:ring-1 focus-within:ring-blue-500 focus-within:border-blue-500">
                                        <input
                                            type="number"
                                            step="0.5"
                                            min="0"
                                            max="100"
                                            value={group.commissionRate}
                                            onChange={(e) => {
                                                const val = parseFloat(e.target.value);
                                                if (!isNaN(val)) {
                                                    handleSetServiceCommission(group.serviceName, val);
                                                }
                                            }}
                                            className="w-11 text-center font-mono font-bold text-slate-900 bg-transparent text-xs outline-none"
                                            title="Digite qualquer porcentagem de comissão para esta modalidade"
                                        />
                                        <span className="text-[11px] font-bold text-slate-500 ml-0.5">%</span>
                                    </div>

                                    <div className="h-4 w-px bg-slate-200"></div>

                                    {/* Botões Rápidos Pré-definidos */}
                                    <div className="flex items-center gap-1">
                                        {[40, 45, 50, 55, 60, 65].map(rate => (
                                            <button
                                                key={rate}
                                                type="button"
                                                onClick={() => handleSetServiceCommission(group.serviceName, rate)}
                                                className={`px-1.5 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                                                    group.commissionRate === rate
                                                        ? 'bg-blue-600 text-white font-bold shadow-2xs'
                                                        : 'text-slate-600 hover:bg-slate-100'
                                                }`}
                                                title={`Definir ${rate}%`}
                                            >
                                                {rate}%
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* TABELA DE CLIENTES DA MODALIDADE (ESTILO PLANILHA MINIMALISTA) */}
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs border-collapse">
                                    <thead>
                                        <tr className="bg-slate-50 text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                                            <th className="py-2.5 px-4 min-w-[170px]">Cliente (Paciente)</th>
                                            <th className="py-2.5 px-3 min-w-[220px]">Presenças no Mês ({group.serviceName})</th>
                                            <th className="py-2.5 px-2 text-center whitespace-nowrap">Aulas</th>
                                            <th className="py-2.5 px-3 min-w-[170px]">Pacote & Saldo</th>
                                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Pacote (R$)</th>
                                            <th className="py-2.5 px-2 text-right whitespace-nowrap">Sessão (R$)</th>
                                            <th className="py-2.5 px-3 text-right whitespace-nowrap font-bold text-slate-900">Total (R$)</th>
                                            <th className="py-2.5 px-3 text-right whitespace-nowrap text-blue-700">Repasse ({group.commissionRate}%)</th>
                                            <th className="py-2.5 px-3 text-right whitespace-nowrap text-slate-500">Clínica (Retido)</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {group.clients.map(client => {
                                            const hasLowRemaining = client.packageRemainingSessions <= 1;

                                            return (
                                                <tr key={client.patientId} className="hover:bg-slate-50/60 transition-colors">
                                                    {/* Nome do Paciente */}
                                                    <td className="py-2 px-4 font-bold text-slate-900 whitespace-nowrap">
                                                        <div className="flex items-center gap-2">
                                                            <div className="w-6 h-6 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center font-bold text-[10px] shrink-0 border border-slate-200">
                                                                {client.patientName.charAt(0)}
                                                            </div>
                                                            <span className="truncate max-w-[160px]" title={client.patientName}>
                                                                {client.patientName}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* Datas de Presença no Mês (Chips Minimalistas e Limpos) */}
                                                    <td className="py-2 px-3">
                                                        <div className="flex flex-wrap items-center gap-1 max-w-[320px]">
                                                            {client.dates.map((d, dIdx) => {
                                                                const dayMonth = d.split('-').slice(1).reverse().join('/');
                                                                return (
                                                                    <span
                                                                        key={dIdx}
                                                                        className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono text-[10px] font-medium"
                                                                        title={`Presença em ${formatDateBR(d)}`}
                                                                    >
                                                                        {dayMonth}
                                                                    </span>
                                                                );
                                                            })}
                                                        </div>
                                                    </td>

                                                    {/* Quantidade de Aulas Realizadas */}
                                                    <td className="py-2 px-2 text-center font-mono font-bold text-slate-900 whitespace-nowrap">
                                                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px]">
                                                            {client.attendanceCount}
                                                        </span>
                                                    </td>

                                                    {/* Pacote Completo & Saldo Restante (clicável para editar no cadastro/financeiro do paciente) */}
                                                    <td className="py-2 px-3 whitespace-nowrap">
                                                        {onEditClientPackage ? (
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setCustomClientPrices(prev => {
                                                                        if (!prev[client.patientId]) return prev;
                                                                        const next = { ...prev };
                                                                        delete next[client.patientId];
                                                                        return next;
                                                                    });
                                                                    onEditClientPackage(client.patientId);
                                                                }}
                                                                className="inline-flex flex-col text-left group/pkg px-2 py-1 -mx-2 -my-1 rounded-lg border border-transparent hover:bg-blue-50/80 hover:border-blue-200 transition-colors cursor-pointer"
                                                                title="Editar pacote deste paciente (sincroniza com a ficha do paciente e o caixa)"
                                                            >
                                                                <div className="flex items-center gap-1.5 text-slate-700 group-hover/pkg:text-blue-700 font-semibold text-[11px]">
                                                                    <Package className="w-3.5 h-3.5 text-slate-400 group-hover/pkg:text-blue-500 shrink-0" />
                                                                    <span>Pacote {client.packageTotalSessions}S</span>
                                                                    <Edit3 className="w-3 h-3 text-blue-500 opacity-60 group-hover/pkg:opacity-100 shrink-0" />
                                                                </div>
                                                                <div className="mt-0.5">
                                                                    <span
                                                                        className={`px-1.5 py-0.2 rounded text-[9px] font-semibold border ${
                                                                            hasLowRemaining
                                                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                        }`}
                                                                    >
                                                                        {client.packageRemainingSessions > 0
                                                                            ? `Restam ${client.packageRemainingSessions} aulas`
                                                                            : 'Pacote Concluído'
                                                                        }
                                                                    </span>
                                                                </div>
                                                            </button>
                                                        ) : (
                                                            <div className="inline-flex flex-col">
                                                                <div className="flex items-center gap-1 text-slate-700 font-semibold text-[11px]">
                                                                    <Package className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                                    <span>Pacote {client.packageTotalSessions}S</span>
                                                                </div>
                                                                <div className="mt-0.5">
                                                                    <span
                                                                        className={`px-1.5 py-0.2 rounded text-[9px] font-semibold border ${
                                                                            hasLowRemaining
                                                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                                                : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                        }`}
                                                                    >
                                                                        {client.packageRemainingSessions > 0
                                                                            ? `Restam ${client.packageRemainingSessions} aulas`
                                                                            : 'Pacote Concluído'
                                                                        }
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* Valor Mensal (Editável Inline) */}
                                                    <td className="py-2 px-2 text-right whitespace-nowrap">
                                                        <div className="inline-flex items-center justify-end gap-1 font-mono font-medium text-slate-800">
                                                            <span className="text-[10px] text-slate-400">R$</span>
                                                            <input
                                                                type="number"
                                                                step="1"
                                                                value={client.monthlyPrice}
                                                                onChange={(e) => {
                                                                    const val = parseFloat(e.target.value);
                                                                    if (!isNaN(val)) {
                                                                        const newUnit = client.packageTotalSessions > 0 ? val / client.packageTotalSessions : client.pricePerSession;
                                                                        setCustomClientPrices(prev => ({
                                                                            ...prev,
                                                                            [client.patientId]: {
                                                                                ...prev[client.patientId],
                                                                                monthlyPrice: val,
                                                                                sessionPrice: newUnit
                                                                            }
                                                                        }));
                                                                    }
                                                                }}
                                                                className="w-14 text-right font-mono font-medium text-slate-800 text-xs bg-slate-50/50 hover:bg-white border-b border-slate-300 focus:border-blue-500 focus:outline-none px-1"
                                                                title="Valor total do pacote contratado (editável — divide automaticamente pelo total de aulas)"
                                                            />
                                                        </div>
                                                    </td>

                                                    {/* Valor Unitário por Sessão */}
                                                    <td className="py-2 px-2 text-right whitespace-nowrap font-mono text-slate-600">
                                                        <div>R$ {client.pricePerSession.toFixed(2)}</div>
                                                        {client.packageTotalSessions > 0 && client.monthlyPrice > 0 && (
                                                            <div className="text-[9px] text-slate-400">
                                                                {client.monthlyPrice.toFixed(0)} ÷ {client.packageTotalSessions} aulas
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* Total Faturado pelo Paciente */}
                                                    <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-bold text-slate-900">
                                                        R$ {client.grossTotal.toFixed(2)}
                                                    </td>

                                                    {/* Repasse ao Profissional (Editável Inline também) */}
                                                    <td className="py-2 px-3 text-right whitespace-nowrap font-mono font-bold text-blue-700">
                                                        <div className="inline-flex items-center justify-end gap-1">
                                                            <span className="text-[10px] text-blue-400">R$</span>
                                                            <input
                                                                type="number"
                                                                step="0.5"
                                                                value={client.commissionEarned.toFixed(2)}
                                                                onChange={(e) => {
                                                                    const val = parseFloat(e.target.value);
                                                                    if (!isNaN(val)) {
                                                                        setCustomClientPrices(prev => ({
                                                                            ...prev,
                                                                            [client.patientId]: {
                                                                                ...prev[client.patientId],
                                                                                customCommissionAmount: val
                                                                            }
                                                                        }));
                                                                    }
                                                                }}
                                                                className="w-16 text-right font-mono font-bold text-blue-700 text-xs bg-transparent hover:bg-blue-50/40 border-b border-transparent hover:border-blue-300 focus:border-blue-500 focus:outline-none px-0.5"
                                                                title="Repasse ao profissional (editável)"
                                                            />
                                                        </div>
                                                    </td>

                                                    {/* Margem Retida da Clínica */}
                                                    <td className="py-2 px-3 text-right whitespace-nowrap font-mono text-slate-500">
                                                        R$ {client.clinicRetained.toFixed(2)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                    {/* RODAPÉ DO BLOCO */}
                                    <tfoot className="bg-slate-50/90 font-mono font-bold text-xs border-t border-slate-200">
                                        <tr>
                                            <td className="py-2.5 px-4 text-slate-700" colSpan={2}>
                                                Subtotal {group.serviceName}: {group.clients.length} pacientes
                                            </td>
                                            <td className="py-2.5 px-2 text-center text-slate-900">
                                                {group.totalAttendances}
                                            </td>
                                            <td colSpan={3}></td>
                                            <td className="py-2.5 px-3 text-right font-bold text-slate-900">
                                                R$ {group.totalGross.toFixed(2)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-bold text-blue-700">
                                                R$ {group.totalCommission.toFixed(2)}
                                            </td>
                                            <td className="py-2.5 px-3 text-right font-medium text-slate-500">
                                                R$ {group.totalClinicRetained.toFixed(2)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    );
                })
            ) : (
                <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-600 text-xs space-y-1">
                    <p className="font-bold text-slate-700">Nenhum atendimento realizado na agenda para este profissional no período selecionado.</p>
                    <p className="text-[11px] text-slate-400">Você pode configurar a remuneração fixa, adicionar bônus/coordenação ou registrar vales e adiantamentos abaixo.</p>
                </div>
            )}

            {/* SEÇÃO DE AVALIAÇÕES CLÍNICAS (SE HOUVER) */}
            {evaluationItems.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                        <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-purple-700" />
                            <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">AVALIAÇÕES CLÍNICAS REALIZADAS ({evaluationItems.length})</h4>
                        </div>
                        <div className="text-xs font-semibold text-slate-600 font-mono">
                            Total repasse: <strong className="text-purple-700">R$ {totalEvaluationsCommission.toFixed(2)}</strong>
                        </div>
                    </div>
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {evaluationItems.map((e, idx) => (
                            <div key={idx} className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between text-xs">
                                <div>
                                    <div className="font-bold text-slate-900">{e.patientName}</div>
                                    <div className="text-[10px] text-slate-500 font-mono">{formatDateBR(e.date)}</div>
                                </div>
                                <div className="text-right font-mono">
                                    <div className="text-xs font-bold text-purple-700">R$ {e.commissionEarned.toFixed(2)}</div>
                                    <div className="text-[10px] text-slate-400">Total R$ {e.price.toFixed(2)}</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* SEÇÃO DE PROVENTOS FIXOS & COORDENAÇÃO (CONFIGURÁVEL) */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
                <div className="flex items-center gap-2 mb-3">
                    <DollarSign className="w-4 h-4 text-slate-600" />
                    <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">REMUNERAÇÃO FIXA, COORDENAÇÃO & PROVENTOS</h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Salário Base CLT / Pró-labore (R$)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            value={fixedSalary}
                            onChange={(e) => setFixedSalary(parseFloat(e.target.value) || 0)}
                            className="w-full text-sm font-bold font-mono text-slate-900 p-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Adicional de Coordenação / Função (R$)
                        </label>
                        <input
                            type="number"
                            step="0.01"
                            value={coordinationBonus}
                            onChange={(e) => setCoordinationBonus(parseFloat(e.target.value) || 0)}
                            className="w-full text-sm font-bold font-mono text-slate-900 p-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                        />
                    </div>

                    <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex flex-col justify-center">
                        <span className="text-[11px] font-semibold text-slate-500">Subtotal Proventos Fixos:</span>
                        <span className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                            R$ {(fixedSalary + coordinationBonus).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </span>
                    </div>
                </div>
            </div>

            {/* SEÇÃO DE VALES DISCRIMINADOS */}
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                    <div className="flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-amber-600 rotate-180" />
                        <h4 className="font-bold text-slate-900 text-xs uppercase tracking-wide">VALES & ADIANTAMENTOS PENDENTES ({pendingAdvances.length})</h4>
                    </div>
                    {onAddAdvance && (
                        <button
                            type="button"
                            onClick={onAddAdvance}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-colors cursor-pointer shadow-2xs"
                        >
                            <Plus className="w-3.5 h-3.5 text-slate-500" />
                            <span>+ Novo Vale</span>
                        </button>
                    )}
                </div>

                {pendingAdvances.length > 0 ? (
                    <div className="p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 text-xs">
                        {pendingAdvances.map(adv => (
                            <div key={adv.id} className="p-3 bg-slate-50 rounded-lg border border-slate-200 flex items-center justify-between">
                                <div>
                                    <div className="font-semibold text-slate-900">{adv.description || 'Vale / Adiantamento'}</div>
                                    <div className="text-[10px] text-slate-500 font-mono">{formatDateBR(adv.advanceDate)} • {adv.paymentMethod?.toUpperCase()}</div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono font-bold text-amber-700 text-xs">
                                        - R$ {Number(adv.amount).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                    </span>
                                    {onDeleteAdvance && (
                                        <button
                                            type="button"
                                            onClick={() => onDeleteAdvance(adv.id)}
                                            className="text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                                            title="Excluir este vale"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-4 text-center text-slate-400 text-xs">
                        Nenhum vale ou adiantamento lançado para este colaborador no período.
                    </div>
                )}
            </div>

            {/* ESPELHO FINAL DE FECHAMENTO (CLEAN WHITE CARD, SEM BANNERS ESCUROS) */}
            <div className="p-5 bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Resumo de Fechamento</span>
                    <h3 className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                        Líquido a Pagar: <span className="text-emerald-700 font-black">R$ {netAmountToPay.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 font-mono">
                        Comissões (R$ {(totalServiceCommission + totalEvaluationsCommission).toFixed(2)}) + Fixo (R$ {(fixedSalary + coordinationBonus).toFixed(2)}) - Vales (R$ {totalAdvancesSum.toFixed(2)})
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    {onExportReport && (
                        <button
                            type="button"
                            onClick={onExportReport}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 transition-all cursor-pointer shadow-2xs"
                        >
                            <Download className="w-4 h-4 text-slate-500" />
                            <span>Exportar Extrato</span>
                        </button>
                    )}
                    {onSavePayroll && (
                        <button
                            type="button"
                            onClick={() => {
                                onSavePayroll({
                                    professionalId: professional.id,
                                    totalSessions: totalSessionsCount,
                                    grossProduction: totalProductionGross + totalEvaluationsGross,
                                    commissionAmount: totalServiceCommission + totalEvaluationsCommission,
                                    clinicRetained: totalClinicMargin + evaluationItems.reduce((acc, e) => acc + e.clinicRetained, 0),
                                    baseSalary: fixedSalary + coordinationBonus,
                                    advancesDeducted: totalAdvancesSum,
                                    advanceIds: pendingAdvances.map(a => a.id),
                                    netAmount: netAmountToPay
                                });
                            }}
                            className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white shadow-sm hover:bg-blue-700 transition-all cursor-pointer"
                        >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Aprovar & Salvar Fechamento</span>
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};


