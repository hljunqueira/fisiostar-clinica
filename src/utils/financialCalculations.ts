import {
    Patient,
    PlanModalityQuota,
    PlanTemplate,
    Professional,
    Session
} from '../types';

export const normalizeModalityName = (value?: string | null): string =>
    (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

export const findMatchingModalityQuotaIndex = (
    quotas: PlanModalityQuota[] | null | undefined,
    sessionType?: string | null
): number => {
    if (!Array.isArray(quotas) || quotas.length === 0 || !sessionType) return -1;
    const normType = normalizeModalityName(sessionType);
    if (!normType) return -1;

    const exactIdx = quotas.findIndex(q => normalizeModalityName(q.modality) === normType);
    if (exactIdx !== -1) return exactIdx;

    const containsIdx = quotas.findIndex(q => {
        const nq = normalizeModalityName(q.modality);
        return nq.length > 0 && (normType.includes(nq) || nq.includes(normType));
    });
    if (containsIdx !== -1) return containsIdx;

    const firstWord = normType.split(' ')[0];
    if (firstWord && firstWord.length >= 5) {
        const prefix = firstWord.slice(0, 5);
        const matches = quotas
            .map((q, idx) => ({ idx, nq: normalizeModalityName(q.modality) }))
            .filter(item => item.nq.startsWith(prefix));
        if (matches.length === 1) return matches[0].idx;
    }

    return -1;
};

export interface SessionCommissionCalculation {
    price: number;
    missingPrice: boolean;
    commissionType: 'percentage' | 'fixed';
    commissionValue: number;
    commissionEarned: number;
    missingCommissionRule: boolean;
    rateLabel: string;
    clinicFee: number;
    clinicRetained: number;
    clinicPercentage: number;
}

/**
 * Normaliza qualquer timestamp ISO/timestamptz do banco para YYYY-MM-DD,
 * evitando bugs de comparação com strings YYYY-MM-DD no último dia do mês.
 */
export function normalizeDateIso(value?: string | null): string {
    if (!value) return '';
    return String(value).trim().split('T')[0].split(' ')[0];
}

/**
 * Identifica registros placeholder vazios ("Particular / Avulso" com 0 sessões e R$ 0,00 pendente).
 */
export function isDummyParticularPlan(plan?: {
    name?: string | null;
    totalSessions?: number;
    total_sessions?: number;
    totalPaid?: number;
    total_paid?: number;
    paymentStatus?: string | null;
    payment_status?: string | null;
    paymentDate?: string | null;
    payment_date?: string | null;
} | null): boolean {
    if (!plan) return true;
    const nameNorm = (plan.name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    const totalSessions = Number(plan.totalSessions ?? plan.total_sessions ?? 0);
    const totalPaid = Number(plan.totalPaid ?? plan.total_paid ?? 0);
    const status = (plan.paymentStatus ?? plan.payment_status ?? '').toLowerCase();
    const payDate = plan.paymentDate ?? plan.payment_date ?? null;

    if (nameNorm.includes('particular') && nameNorm.includes('avulso')) {
        return totalPaid <= 0 && (totalSessions <= 1 || status !== 'paid' || !payDate);
    }
    return false;
}

/**
 * Resolve o preço real de uma sessão sem nenhum valor hardcoded (retorna 0 se não configurado).
 * Ordem estritamente baseada em dados reais:
 * 1. Se a sessão está dentro do pacote (!isOutsidePlan) e o paciente tem pacote pago ativo:
 *    - cota da modalidade em plano Combo (allocatedValue / totalSessions)
 *    - valor unitário real do pacote (totalPaid / totalSessions)
 *    - template cadastrado em plan_templates com o mesmo nome do pacote
 * 2. session.price (> 0) — sessões avulsas (isOutsidePlan) ou pacientes sem pacote pago
 * 3. Template de plano cadastrado em plan_templates correspondente à modalidade
 * 4. professional.hourlyRate (> 0)
 * 5. 0 (sem chute de R$ 85 / R$ 100 / R$ 60 / R$ 35)
 */
export function resolveSessionPrice(params: {
    session: Session;
    prof?: Professional;
    patient?: Patient;
    planTemplates?: PlanTemplate[];
}): number {
    const { session, prof, patient, planTemplates = [] } = params;

    if (!session.isOutsidePlan && patient?.plan && !isDummyParticularPlan(patient.plan)) {
        if (Array.isArray(patient.plan.modalityQuotas) && patient.plan.modalityQuotas.length > 0) {
            const qIdx = findMatchingModalityQuotaIndex(patient.plan.modalityQuotas, session.type);
            if (qIdx !== -1) {
                const quota = patient.plan.modalityQuotas[qIdx];
                if (quota.allocatedValue && Number(quota.allocatedValue) > 0 && quota.totalSessions > 0) {
                    return Math.round((Number(quota.allocatedValue) / quota.totalSessions) * 100) / 100;
                }
            }
        }

        if (
            patient.plan.totalPaid &&
            patient.plan.totalSessions &&
            Number(patient.plan.totalPaid) > 0 &&
            Number(patient.plan.totalSessions) > 0
        ) {
            return Math.round((Number(patient.plan.totalPaid) / Number(patient.plan.totalSessions)) * 100) / 100;
        }

        if (planTemplates.length > 0 && patient.plan.name) {
            const planNameNorm = patient.plan.name.toLowerCase().trim();
            const tmpl = planTemplates.find(t => t.name.toLowerCase().trim() === planNameNorm);
            if (tmpl) {
                if (Array.isArray(tmpl.modalityQuotas) && tmpl.modalityQuotas.length > 0) {
                    const qIdx = findMatchingModalityQuotaIndex(tmpl.modalityQuotas, session.type);
                    if (qIdx !== -1) {
                        const quota = tmpl.modalityQuotas[qIdx];
                        if (quota.allocatedValue && Number(quota.allocatedValue) > 0 && quota.totalSessions > 0) {
                            return Math.round((Number(quota.allocatedValue) / quota.totalSessions) * 100) / 100;
                        }
                    }
                }
                if (tmpl.price > 0 && tmpl.sessions > 0) {
                    return Math.round((tmpl.price / tmpl.sessions) * 100) / 100;
                }
            }
        }
    }

    if (session.price !== undefined && session.price !== null && Number(session.price) > 0) {
        return Number(session.price);
    }

    if (planTemplates.length > 0 && session.type) {
        const sessionTypeNorm = session.type.toLowerCase().trim();
        const matchedTmpl = planTemplates.find(t => {
            const tNorm = t.name.toLowerCase().trim();
            return tNorm.includes(sessionTypeNorm) || sessionTypeNorm.includes(tNorm);
        });
        if (matchedTmpl && matchedTmpl.price > 0 && matchedTmpl.sessions > 0) {
            return Math.round((matchedTmpl.price / matchedTmpl.sessions) * 100) / 100;
        }
    }

    if (prof && prof.hourlyRate && Number(prof.hourlyRate) > 0) {
        return Number(prof.hourlyRate);
    }

    return 0;
}

/**
 * Encontra a regra de serviço cadastrada em professional_services para uma modalidade.
 */
export function findProfessionalServiceRule(prof: Professional, serviceName?: string | null) {
    const services = prof.services || [];
    if (services.length === 0) return null;

    const norm = (serviceName || '').trim().toLowerCase();
    if (!norm) {
        return services.length === 1 ? services[0] : null;
    }

    const exact = services.find(s => s.serviceName.trim().toLowerCase() === norm);
    if (exact) return exact;

    const partial = services.find(s => {
        const sn = s.serviceName.trim().toLowerCase();
        return norm.includes(sn) || sn.includes(norm);
    });
    if (partial) return partial;

    return null;
}

/**
 * Calcula comissão real de uma sessão com ZERO fallbacks hardcoded (sem 50% / 25% / 60% / 55% inventados).
 * - Lê exclusivamente de `prof.services` (tabela `professional_services`).
 * - Sócio (`contractType === 'socio'`) sem retenção configurada recebe 100% da produção própria.
 * - Demais profissionais sem regra cadastrada retornam 0% com `missingCommissionRule: true`.
 */
export function calculateSessionCommission(params: {
    session: Session;
    prof: Professional;
    patient?: Patient;
    planTemplates?: PlanTemplate[];
    overridePrice?: number;
    overrideCommissionType?: 'percentage' | 'fixed';
    overrideCommissionValue?: number;
    chargeClinicFee?: boolean;
}): SessionCommissionCalculation {
    const {
        session,
        prof,
        patient,
        planTemplates = [],
        overridePrice,
        overrideCommissionType,
        overrideCommissionValue,
        chargeClinicFee = true
    } = params;

    const price = overridePrice !== undefined
        ? Math.max(0, Number(overridePrice))
        : resolveSessionPrice({ session, prof, patient, planTemplates });
    const missingPrice = price <= 0;

    let commissionType: 'percentage' | 'fixed' = 'percentage';
    let commissionValue = 0;
    let missingCommissionRule = false;

    if (overrideCommissionValue !== undefined) {
        commissionType = overrideCommissionType || 'percentage';
        commissionValue = Math.max(0, Number(overrideCommissionValue));
    } else if (!chargeClinicFee || prof.contractType === 'socio') {
        const matchedSocioService = findProfessionalServiceRule(prof, session.type);
        if (chargeClinicFee && matchedSocioService) {
            commissionType = matchedSocioService.commissionType;
            commissionValue = Number(matchedSocioService.commissionValue || 0);
        } else {
            commissionType = 'percentage';
            commissionValue = 100;
        }
    } else {
        const matchedService = findProfessionalServiceRule(prof, session.type);
        if (matchedService) {
            commissionType = matchedService.commissionType;
            commissionValue = Number(matchedService.commissionValue || 0);
        } else {
            commissionType = 'percentage';
            commissionValue = 0;
            missingCommissionRule = true;
        }
    }

    let commissionEarned = 0;
    let rateLabel = '';

    if (missingCommissionRule) {
        commissionEarned = 0;
        rateLabel = 'Sem regra';
    } else if (commissionType === 'percentage') {
        commissionEarned = Math.round(((price * commissionValue) / 100) * 100) / 100;
        rateLabel = `${commissionValue}%`;
    } else {
        commissionEarned = commissionValue;
        rateLabel = `R$ ${commissionValue.toFixed(2)}`;
    }

    let clinicFee = 0;
    if (chargeClinicFee && prof.contractType === 'partnership') {
        if (prof.clinicFeeType === 'percentage') {
            clinicFee = Math.round(((price * (prof.clinicFeeValue || 0)) / 100) * 100) / 100;
        } else if (prof.clinicFeeType === 'fixed') {
            clinicFee = Number(prof.clinicFeeValue || 0);
        }
    }

    const clinicRetained = Math.max(0, Math.round((price - commissionEarned) * 100) / 100);
    const clinicPercentage = missingCommissionRule
        ? 0
        : commissionType === 'percentage'
            ? Math.max(0, 100 - commissionValue)
            : (price > 0 ? Math.round((clinicRetained / price) * 100) : 0);

    return {
        price,
        missingPrice,
        commissionType,
        commissionValue,
        commissionEarned,
        missingCommissionRule,
        rateLabel,
        clinicFee,
        clinicRetained,
        clinicPercentage
    };
}
