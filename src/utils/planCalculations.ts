export type WeeklyFrequencyOption = '0' | '1' | '2' | '3' | '4' | '5' | 'manual';

export function getLocalTodayIso(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

export function addDaysToIso(isoDate: string, days: number): string {
    const clean = (isoDate || getLocalTodayIso()).split('T')[0];
    const [y, m, d] = clean.split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
    dt.setUTCDate(dt.getUTCDate() + Math.round(days));
    return dt.toISOString().split('T')[0];
}

export function addMonthsToIso(isoDate: string, months: number): string {
    const clean = (isoDate || getLocalTodayIso()).split('T')[0];
    const [y, m, d] = clean.split('-').map(Number);
    const targetMonthIndex = (m || 1) - 1 + Math.round(months);
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d || 1, lastDayOfTargetMonth);
    const dt = new Date(Date.UTC(targetYear, normalizedMonth, clampedDay));
    return dt.toISOString().split('T')[0];
}

function extractExplicitMonths(planName?: string | null): number | null {
    if (!planName) return null;
    const norm = planName
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const match = norm.match(/(\d+)\s*mes(es)?/);
    if (!match) return null;
    const months = Number(match[1]);
    return Number.isFinite(months) && months > 0 ? months : null;
}

/**
 * Infere a frequência semanal SOMENTE quando explícita no nome do plano,
 * derivada de duração em meses + total de sessões, ou sessão avulsa (1 sessão).
 * Sem chutes arbitrários: retorna 'manual' quando não for determinável.
 */
export function inferWeeklyFrequency(planName?: string | null, totalSessions?: number): WeeklyFrequencyOption {
    const total = Number(totalSessions || 0);
    const norm = (planName || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    if (
        total === 1 ||
        norm.includes('avulsa') ||
        norm.includes('avulso') ||
        norm.includes('avaliacao') ||
        norm.includes('aplicacao') ||
        norm.includes('infiltracao') ||
        norm.includes('palmilha')
    ) {
        return '0';
    }

    const freqMatch = norm.match(/(\d)\s*x\s*(?:(?:na|por|p\/|\/)\s*)?(?:semana|semanal|sem\b)/);
    if (freqMatch) {
        const f = Number(freqMatch[1]);
        if (f >= 1 && f <= 5) return String(f) as WeeklyFrequencyOption;
    }

    const months = extractExplicitMonths(planName);
    if (months && total > 1) {
        const inferred = Math.round(total / (months * 4));
        if (inferred >= 1 && inferred <= 5) {
            return String(inferred) as WeeklyFrequencyOption;
        }
    }

    return 'manual';
}

export interface CalculatePlanEndDateParams {
    referenceDate: string; // YYYY-MM-DD (data de início do plano)
    totalSessions: number;
    remainingSessions: number;
    weeklyFrequency: WeeklyFrequencyOption;
    planName?: string | null;
    todayIso?: string;
}

export interface PlanEndDateCalculation {
    endDate: string | null;
    basis: 'calendar_months' | 'remaining_from_today' | 'total_from_start' | 'single_day' | 'manual';
    explanation: string;
}

/**
 * Calcula a data prevista de término (validade) do pacote com explicação transparente:
 * - Plano novo (0 realizadas, ou remaining === total):
 *   - Se o nome declara meses (ex.: "6 MESES" com 48 aulas 2x/sem), soma meses calendário exatos a partir de referenceDate.
 *   - Caso contrário, soma as semanas de totalSessions a partir de referenceDate.
 * - Plano em andamento (0 < remaining < total):
 *   - Conta as sessões RESTANTES a partir de max(referenceDate, hoje), evitando jogar a validade no passado
 *     quando o usuário informa a data retroativa real de início do pacote.
 */
export function calculatePlanEndDateDetailed({
    referenceDate,
    totalSessions,
    remainingSessions,
    weeklyFrequency,
    planName,
    todayIso
}: CalculatePlanEndDateParams): PlanEndDateCalculation {
    if (weeklyFrequency === 'manual') {
        return { endDate: null, basis: 'manual', explanation: 'Validade definida manualmente' };
    }

    const cleanRef = (referenceDate || getLocalTodayIso()).split('T')[0];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanRef) || Number(cleanRef.slice(0, 4)) < 2000) {
        return { endDate: null, basis: 'manual', explanation: '' };
    }
    const today = (todayIso || getLocalTodayIso()).split('T')[0];
    const total = Math.max(0, Number(totalSessions || 0));
    const rem = Math.max(0, Number(remainingSessions || 0));

    if (total === 0) {
        return { endDate: null, basis: 'manual', explanation: '' };
    }

    const isInProgress = rem > 0 && rem < total;
    const sessionsToCount = isInProgress ? rem : total;

    if (weeklyFrequency === '0' || sessionsToCount <= 1) {
        const base = isInProgress && cleanRef < today ? today : cleanRef;
        const endDate = addDaysToIso(base, 0);
        return {
            endDate,
            basis: 'single_day',
            explanation: `Sessão única em ${formatIsoToBr(endDate)}`
        };
    }

    const freq = Number(weeklyFrequency);
    if (!Number.isFinite(freq) || freq <= 0) {
        return { endDate: null, basis: 'manual', explanation: '' };
    }

    // Plano novo com duração explícita em meses (ex.: "PILATES 2X NA SEMANA/6 MESES" = 48 sessões)
    if (!isInProgress) {
        const explicitMonths = extractExplicitMonths(planName);
        if (explicitMonths && total === explicitMonths * freq * 4) {
            const endDate = addMonthsToIso(cleanRef, explicitMonths);
            return {
                endDate,
                basis: 'calendar_months',
                explanation: `${total} aulas (${explicitMonths} ${explicitMonths === 1 ? 'mês' : 'meses'}) a partir de ${formatIsoToBr(cleanRef)} → ${formatIsoToBr(endDate)}`
            };
        }
    }

    // Para plano em andamento com início retroativo, projeta saldo restante a partir de HOJE
    const baseDate = isInProgress && cleanRef < today ? today : cleanRef;

    let totalDays = 0;
    if (freq === 1) {
        totalDays = (sessionsToCount - 1) * 7;
    } else {
        const fullWeeks = Math.floor((sessionsToCount - 1) / freq);
        const posInLastWeek = (sessionsToCount - 1) % freq;
        const stepDays = Math.max(1, Math.floor(7 / freq));
        totalDays = fullWeeks * 7 + posInLastWeek * stepDays;
    }

    const endDate = addDaysToIso(baseDate, totalDays);

    if (isInProgress) {
        const fromLabel = cleanRef < today ? 'hoje' : formatIsoToBr(baseDate);
        return {
            endDate,
            basis: 'remaining_from_today',
            explanation: `${sessionsToCount} aulas restantes (${freq}x/sem) a partir de ${fromLabel} → ${formatIsoToBr(endDate)}`
        };
    }

    return {
        endDate,
        basis: 'total_from_start',
        explanation: `${sessionsToCount} aulas (${freq}x/sem) a partir de ${formatIsoToBr(baseDate)} → ${formatIsoToBr(endDate)}`
    };
}

export function calculatePlanEndDate(params: CalculatePlanEndDateParams): string | null {
    return calculatePlanEndDateDetailed(params).endDate;
}

export type PlanRenewalState = 'none' | 'needs_renewal' | 'ending_soon' | 'extended_balance' | 'active';

export interface PlanRenewalStatus {
    state: PlanRenewalState;
    label: string;
    remainingSessions: number;
    totalSessions: number;
    daysUntilExpiry: number | null;
    isDatePast: boolean;
}

/**
 * Regra única de renovação/cobrança para todos os painéis e automações:
 * - O SALDO DE SESSÕES manda na cobrança e renovação.
 * - Se a data prevista passou (atestado, reposição, recesso) mas ainda há saldo (> 2 sessões),
 *   NUNCA marca como "Expirado" para cobrança — marca como "Com saldo • Reposição".
 */
export function getPlanRenewalStatus(
    plan?: {
        name?: string | null;
        totalSessions?: number;
        remainingSessions?: number;
        expiresAt?: string | null;
    } | null,
    todayIso?: string
): PlanRenewalStatus {
    if (!plan) {
        return {
            state: 'none',
            label: 'Sem plano ativo',
            remainingSessions: 0,
            totalSessions: 0,
            daysUntilExpiry: null,
            isDatePast: false
        };
    }

    const totalSessions = Number(plan.totalSessions || 0);
    const remainingSessions = Number(plan.remainingSessions ?? 0);
    const nameNorm = (plan.name || '').toLowerCase();

    if (totalSessions <= 0 || (nameNorm.includes('particular') && nameNorm.includes('avulso') && totalSessions <= 1)) {
        return {
            state: 'none',
            label: 'Avulso / Sem pacote',
            remainingSessions,
            totalSessions,
            daysUntilExpiry: null,
            isDatePast: false
        };
    }

    const today = (todayIso || getLocalTodayIso()).split('T')[0];
    let daysUntilExpiry: number | null = null;
    let isDatePast = false;

    if (plan.expiresAt) {
        const expClean = String(plan.expiresAt).split('T')[0];
        const [ty, tm, td] = today.split('-').map(Number);
        const [ey, em, ed] = expClean.split('-').map(Number);
        const tMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
        const eMs = Date.UTC(ey, (em || 1) - 1, ed || 1);
        daysUntilExpiry = Math.round((eMs - tMs) / (1000 * 60 * 60 * 24));
        isDatePast = daysUntilExpiry < 0;
    }

    if (remainingSessions <= 0) {
        return {
            state: 'needs_renewal',
            label: 'Saldo encerrado • Renovar',
            remainingSessions: 0,
            totalSessions,
            daysUntilExpiry,
            isDatePast
        };
    }

    if (remainingSessions <= 2) {
        return {
            state: 'ending_soon',
            label: remainingSessions === 1 ? 'Última sessão • Avisar renovação' : `Restam ${remainingSessions} sessões • Renovar`,
            remainingSessions,
            totalSessions,
            daysUntilExpiry,
            isDatePast
        };
    }

    if (isDatePast) {
        return {
            state: 'extended_balance',
            label: `Com saldo (${remainingSessions} sessões) • Reposição`,
            remainingSessions,
            totalSessions,
            daysUntilExpiry,
            isDatePast: true
        };
    }

    return {
        state: 'active',
        label: daysUntilExpiry !== null ? `Previsto para ${daysUntilExpiry} dias` : 'Plano vigente',
        remainingSessions,
        totalSessions,
        daysUntilExpiry,
        isDatePast: false
    };
}

export function formatIsoToBr(isoDate?: string | null): string {
    if (!isoDate) return '-';
    const clean = String(isoDate).split('T')[0];
    const [y, m, d] = clean.split('-');
    if (!y || !m || !d) return clean;
    return `${d}/${m}/${y}`;
}
