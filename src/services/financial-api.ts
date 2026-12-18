import { supabase } from '../lib/supabase';
import type { Payment, CreatePayment, MarkAsPaidData, Expense, CreateExpense, PaymentFilters, Revenue, CreateRevenue, RevenueFilters } from '../types/financial';

// =====================================================
// PAYMENTS API
// =====================================================

export const paymentsApi = {
    /**
     * Get all payments with optional filters
     */
    async getAll(filters?: PaymentFilters): Promise<Payment[]> {
        let query = supabase
            .from('payments')
            .select('*')
            .order('period_start', { ascending: false });

        if (filters?.professionalId) {
            query = query.eq('professional_id', filters.professionalId);
        }
        if (filters?.status) {
            query = query.eq('status', filters.status);
        }
        if (filters?.periodStart) {
            query = query.gte('period_start', filters.periodStart);
        }
        if (filters?.periodEnd) {
            query = query.lte('period_end', filters.periodEnd);
        }

        const { data, error } = await query;
        if (error) throw error;

        return data.map(p => ({
            id: p.id,
            professionalId: p.professional_id,
            unitId: p.unit_id,
            periodStart: p.period_start,
            periodEnd: p.period_end,
            totalSessions: p.total_sessions,
            amountPerSession: Number(p.amount_per_session || 0),
            totalAmount: Number(p.total_amount || 0),
            baseSalary: Number(p.base_salary || 0),
            commissionAmount: Number(p.commission_amount || 0),
            advancesDeducted: Number(p.advances_deducted || 0),
            clinicFeeDeducted: Number(p.clinic_fee_deducted || 0),
            netAmount: Number(p.net_amount !== null && p.net_amount !== undefined ? p.net_amount : p.total_amount),
            verifiedSessionsCount: p.verified_sessions_count || p.total_sessions || 0,
            auditDetails: p.audit_details || [],
            status: p.status,
            paidAt: p.paid_at,
            paidBy: p.paid_by,
            paymentMethod: p.payment_method,
            notes: p.notes,
            createdAt: p.created_at,
            updatedAt: p.updated_at
        }));
    },

    /**
     * Create a new payment record
     */
    async create(payment: CreatePayment): Promise<Payment> {
        const { data, error } = await supabase
            .from('payments')
            .insert({
                professional_id: payment.professionalId,
                unit_id: payment.unitId || null,
                period_start: payment.periodStart,
                period_end: payment.periodEnd,
                total_sessions: payment.totalSessions,
                amount_per_session: payment.amountPerSession,
                total_amount: payment.totalAmount,
                base_salary: payment.baseSalary || 0,
                commission_amount: payment.commissionAmount || 0,
                advances_deducted: payment.advancesDeducted || 0,
                clinic_fee_deducted: payment.clinicFeeDeducted || 0,
                net_amount: payment.netAmount !== undefined ? payment.netAmount : payment.totalAmount,
                verified_sessions_count: payment.verifiedSessionsCount || payment.totalSessions,
                audit_details: payment.auditDetails || [],
                notes: payment.notes || null,
                status: 'pending'
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            periodStart: data.period_start,
            periodEnd: data.period_end,
            totalSessions: data.total_sessions,
            amountPerSession: Number(data.amount_per_session || 0),
            totalAmount: Number(data.total_amount || 0),
            baseSalary: Number(data.base_salary || 0),
            commissionAmount: Number(data.commission_amount || 0),
            advancesDeducted: Number(data.advances_deducted || 0),
            clinicFeeDeducted: Number(data.clinic_fee_deducted || 0),
            netAmount: Number(data.net_amount || data.total_amount || 0),
            verifiedSessionsCount: data.verified_sessions_count || data.total_sessions || 0,
            auditDetails: data.audit_details || [],
            status: data.status,
            paidAt: data.paid_at,
            paidBy: data.paid_by,
            paymentMethod: data.payment_method,
            notes: data.notes,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Update an existing pending payment (prevents duplicate records on re-approval)
     */
    async update(id: string, payment: Partial<CreatePayment>): Promise<Payment> {
        const updateData: Record<string, any> = {};
        if (payment.unitId !== undefined) updateData.unit_id = payment.unitId || null;
        if (payment.periodStart !== undefined) updateData.period_start = payment.periodStart;
        if (payment.periodEnd !== undefined) updateData.period_end = payment.periodEnd;
        if (payment.totalSessions !== undefined) updateData.total_sessions = payment.totalSessions;
        if (payment.amountPerSession !== undefined) updateData.amount_per_session = payment.amountPerSession;
        if (payment.totalAmount !== undefined) updateData.total_amount = payment.totalAmount;
        if (payment.baseSalary !== undefined) updateData.base_salary = payment.baseSalary;
        if (payment.commissionAmount !== undefined) updateData.commission_amount = payment.commissionAmount;
        if (payment.advancesDeducted !== undefined) updateData.advances_deducted = payment.advancesDeducted;
        if (payment.clinicFeeDeducted !== undefined) updateData.clinic_fee_deducted = payment.clinicFeeDeducted;
        if (payment.netAmount !== undefined) updateData.net_amount = payment.netAmount;
        if (payment.verifiedSessionsCount !== undefined) updateData.verified_sessions_count = payment.verifiedSessionsCount;
        if (payment.auditDetails !== undefined) updateData.audit_details = payment.auditDetails;
        if (payment.notes !== undefined) updateData.notes = payment.notes || null;

        const { data, error } = await supabase
            .from('payments')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            periodStart: data.period_start,
            periodEnd: data.period_end,
            totalSessions: data.total_sessions,
            amountPerSession: Number(data.amount_per_session || 0),
            totalAmount: Number(data.total_amount || 0),
            baseSalary: Number(data.base_salary || 0),
            commissionAmount: Number(data.commission_amount || 0),
            advancesDeducted: Number(data.advances_deducted || 0),
            clinicFeeDeducted: Number(data.clinic_fee_deducted || 0),
            netAmount: Number(data.net_amount || data.total_amount || 0),
            verifiedSessionsCount: data.verified_sessions_count || data.total_sessions || 0,
            auditDetails: data.audit_details || [],
            status: data.status,
            paidAt: data.paid_at,
            paidBy: data.paid_by,
            paymentMethod: data.payment_method,
            notes: data.notes,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Mark a payment as paid
     */
    async markAsPaid(id: string, paidData: MarkAsPaidData): Promise<Payment> {
        const { data, error } = await supabase
            .from('payments')
            .update({
                status: 'paid',
                paid_at: new Date().toISOString(),
                paid_by: paidData.paidBy,
                payment_method: paidData.paymentMethod,
                notes: paidData.notes
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            periodStart: data.period_start,
            periodEnd: data.period_end,
            totalSessions: data.total_sessions,
            amountPerSession: Number(data.amount_per_session || 0),
            totalAmount: Number(data.total_amount || 0),
            baseSalary: Number(data.base_salary || 0),
            commissionAmount: Number(data.commission_amount || 0),
            advancesDeducted: Number(data.advances_deducted || 0),
            clinicFeeDeducted: Number(data.clinic_fee_deducted || 0),
            netAmount: Number(data.net_amount || data.total_amount || 0),
            verifiedSessionsCount: data.verified_sessions_count || data.total_sessions || 0,
            auditDetails: data.audit_details || [],
            status: data.status,
            paidAt: data.paid_at,
            paidBy: data.paid_by,
            paymentMethod: data.payment_method,
            notes: data.notes,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Cancel a payment
     */
    async cancel(id: string): Promise<Payment> {
        const { data, error } = await supabase
            .from('payments')
            .update({ status: 'cancelled' })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            professionalId: data.professional_id,
            periodStart: data.period_start,
            periodEnd: data.period_end,
            totalSessions: data.total_sessions,
            amountPerSession: data.amount_per_session,
            totalAmount: data.total_amount,
            status: data.status,
            paidAt: data.paid_at,
            paidBy: data.paid_by,
            paymentMethod: data.payment_method,
            notes: data.notes,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Get payment by ID
     */
    async getById(id: string): Promise<Payment> {
        const payments = await this.getAll();
        const payment = payments.find(p => p.id === id);
        if (!payment) throw new Error('Payment not found');
        return payment;
    }
};

// =====================================================
// EXPENSES API
// =====================================================

export const expensesApi = {
    /**
     * Get all expenses for a unit
     */
    async getAll(unitId?: string): Promise<Expense[]> {
        let query = supabase
            .from('expenses')
            .select('*')
            .order('expense_date', { ascending: false });

        if (unitId && unitId !== 'ALL') {
            query = query.eq('unit_id', unitId);
        }

        const { data, error } = await query;

        if (error) throw error;

        return data.map(e => ({
            id: e.id,
            unitId: e.unit_id,
            category: e.category,
            description: e.description,
            amount: e.amount,
            expenseDate: e.expense_date,
            paid: e.paid,
            paidAt: e.paid_at,
            createdBy: e.created_by,
            createdAt: e.created_at,
            updatedAt: e.updated_at
        }));
    },

    /**
     * Create a new expense
     */
    async create(expense: CreateExpense): Promise<Expense> {
        const { data, error } = await supabase
            .from('expenses')
            .insert({
                unit_id: expense.unitId,
                category: expense.category,
                description: expense.description,
                amount: expense.amount,
                expense_date: expense.expenseDate,
                created_by: expense.createdBy
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            unitId: data.unit_id,
            category: data.category,
            description: data.description,
            amount: data.amount,
            expenseDate: data.expense_date,
            paid: data.paid,
            paidAt: data.paid_at,
            createdBy: data.created_by,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Update an expense
     */
    async update(id: string, updates: Partial<CreateExpense>): Promise<Expense> {
        const { data, error } = await supabase
            .from('expenses')
            .update({
                category: updates.category,
                description: updates.description,
                amount: updates.amount,
                expense_date: updates.expenseDate
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            unitId: data.unit_id,
            category: data.category,
            description: data.description,
            amount: data.amount,
            expenseDate: data.expense_date,
            paid: data.paid,
            paidAt: data.paid_at,
            createdBy: data.created_by,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Mark expense as paid
     */
    async markAsPaid(id: string): Promise<Expense> {
        const { data, error } = await supabase
            .from('expenses')
            .update({
                paid: true,
                paid_at: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            unitId: data.unit_id,
            category: data.category,
            description: data.description,
            amount: data.amount,
            expenseDate: data.expense_date,
            paid: data.paid,
            paidAt: data.paid_at,
            createdBy: data.created_by,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Delete an expense
     */
    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('expenses')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

// =====================================================
// REVENUES API
// =====================================================

export function getPaymentFeePercentage(paymentMethod?: string | null): number {
    const m = (paymentMethod || '').toLowerCase();
    if (m === 'cartao_debito' || m === 'debito') return 1.45;
    if (m === 'cartao_credito' || m === 'credito') return 3.51;
    return 0;
}

export const revenuesApi = {
    /**
     * Get all revenues with optional filters
     */
    async getAll(filters?: RevenueFilters): Promise<Revenue[]> {
        let query = supabase
            .from('revenues')
            .select('*')
            .order('date', { ascending: false });

        if (filters?.unitId && filters.unitId !== 'ALL') {
            query = query.eq('unit_id', filters.unitId);
        }
        if (filters?.patientId) {
            query = query.eq('patient_id', filters.patientId);
        }
        if (filters?.category) {
            query = query.eq('category', filters.category);
        }
        if (filters?.startDate) {
            query = query.gte('date', filters.startDate);
        }
        if (filters?.endDate) {
            query = query.lte('date', filters.endDate);
        }
        if (filters?.received !== undefined) {
            query = query.eq('received', filters.received);
        }

        const { data, error } = await query;
        if (error) throw error;

        return data.map(r => ({
            id: r.id,
            unitId: r.unit_id,
            patientId: r.patient_id,
            patientPlanId: r.patient_plan_id,
            professionalId: r.professional_id,
            category: r.category,
            description: r.description,
            amount: r.amount,
            feePercentage: Number(r.fee_percentage || 0),
            netAmount: Number(r.net_amount || r.amount),
            revenueDate: r.date,
            paymentMethod: r.payment_method,
            received: r.received,
            receivedAt: r.received_at,
            createdBy: r.created_by,
            createdAt: r.created_at,
            updatedAt: r.updated_at
        }));
    },

    /**
     * Create a new revenue record
     */
    async create(revenue: CreateRevenue & { received?: boolean }): Promise<Revenue> {
        const feePct = revenue.feePercentage !== undefined
            ? revenue.feePercentage
            : getPaymentFeePercentage(revenue.paymentMethod);
        const netVal = revenue.netAmount !== undefined
            ? revenue.netAmount
            : Number((revenue.amount * (1 - feePct / 100)).toFixed(2));
        const isReceived = revenue.received !== undefined ? revenue.received : true;

        const { data, error } = await supabase
            .from('revenues')
            .insert({
                unit_id: revenue.unitId,
                patient_id: revenue.patientId,
                patient_plan_id: revenue.patientPlanId,
                professional_id: revenue.professionalId,
                category: revenue.category,
                description: revenue.description,
                amount: revenue.amount,
                fee_percentage: feePct,
                net_amount: netVal,
                date: revenue.revenueDate,
                payment_method: revenue.paymentMethod,
                received: isReceived,
                received_at: isReceived ? new Date().toISOString() : null,
                created_by: revenue.createdBy
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            unitId: data.unit_id,
            patientId: data.patient_id,
            patientPlanId: data.patient_plan_id,
            professionalId: data.professional_id,
            category: data.category,
            description: data.description,
            amount: data.amount,
            feePercentage: Number(data.fee_percentage || 0),
            netAmount: Number(data.net_amount || data.amount),
            revenueDate: data.date,
            paymentMethod: data.payment_method,
            received: data.received,
            receivedAt: data.received_at,
            createdBy: data.created_by,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Mark revenue as received
     */
    async markAsReceived(id: string): Promise<Revenue> {
        const { data, error } = await supabase
            .from('revenues')
            .update({
                received: true,
                received_at: new Date().toISOString()
            })
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            unitId: data.unit_id,
            patientId: data.patient_id,
            patientPlanId: data.patient_plan_id,
            professionalId: data.professional_id,
            category: data.category,
            description: data.description,
            amount: data.amount,
            revenueDate: data.date,
            paymentMethod: data.payment_method,
            received: data.received,
            receivedAt: data.received_at,
            createdBy: data.created_by,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    /**
     * Delete a revenue record
     */
    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('revenues')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    /**
     * Delete any revenue associated with a patient plan
     */
    async deleteByPlanId(planId: string): Promise<void> {
        const { error } = await supabase
            .from('revenues')
            .delete()
            .eq('patient_plan_id', planId);

        if (error) throw error;
    },

    /**
     * Synchronize a patient plan with revenues (Cashflow / Faturamento)
     * Supports card fee calculation and optional monthly installment splitting.
     */
    async syncPlanRevenue(params: {
        planId: string;
        patientId: string;
        unitId?: string;
        professionalId?: string | null;
        amount: number;
        date: string;
        description: string;
        paymentMethod: string;
        isPaid: boolean;
        installments?: number;
        splitMonthly?: boolean;
        paymentSplits?: Array<{
            paymentMethod: string;
            amount: number;
            installments?: number;
            splitMonthly?: boolean;
        }>;
    }): Promise<void> {
        // Sempre limpa lançamentos antigos vinculados a este plano para evitar duplicação ao editar/reparcelar
        await supabase
            .from('revenues')
            .delete()
            .eq('patient_plan_id', params.planId);

        const validSplits = (params.paymentSplits || []).filter(s => Number(s.amount) > 0);
        if (validSplits.length > 0) {
            if (!params.isPaid) return;
            const rowsToInsert: any[] = [];
            for (const splitItem of validSplits) {
                const amt = Number(splitItem.amount);
                const feePct = getPaymentFeePercentage(splitItem.paymentMethod);
                const netAmt = Number((amt * (1 - feePct / 100)).toFixed(2));
                rowsToInsert.push({
                    unit_id: params.unitId || null,
                    patient_id: params.patientId,
                    patient_plan_id: params.planId,
                    professional_id: params.professionalId || null,
                    amount: amt,
                    fee_percentage: feePct,
                    net_amount: netAmt,
                    date: params.date,
                    description: `${params.description} (${splitItem.paymentMethod.toUpperCase()})`,
                    payment_method: splitItem.paymentMethod,
                    received: true,
                    received_at: new Date().toISOString(),
                    category: 'patient_plan'
                });
            }
            if (rowsToInsert.length > 0) {
                await supabase.from('revenues').insert(rowsToInsert);
            }
            return;
        }

        if (!params.isPaid || params.amount <= 0) {
            return;
        }

        const feePct = getPaymentFeePercentage(params.paymentMethod);
        const installments = Math.max(1, Math.min(12, Math.floor(params.installments || 1)));
        const split = Boolean(params.splitMonthly) && installments > 1;

        if (split) {
            const [y, m, d] = (params.date || new Date().toISOString().split('T')[0]).split('-').map(Number);
            const perInstallment = Number((params.amount / installments).toFixed(2));
            const rows = Array.from({ length: installments }, (_, idx) => {
                const targetDate = new Date(y, (m - 1) + idx, d, 12, 0, 0);
                const yStr = targetDate.getFullYear();
                const mStr = (targetDate.getMonth() + 1).toString().padStart(2, '0');
                const dStr = targetDate.getDate().toString().padStart(2, '0');
                const amt = idx === installments - 1
                    ? Number((params.amount - perInstallment * (installments - 1)).toFixed(2))
                    : perInstallment;
                const netAmt = Number((amt * (1 - feePct / 100)).toFixed(2));
                return {
                    unit_id: params.unitId || null,
                    patient_id: params.patientId,
                    patient_plan_id: params.planId,
                    professional_id: params.professionalId || null,
                    amount: amt,
                    fee_percentage: feePct,
                    net_amount: netAmt,
                    date: `${yStr}-${mStr}-${dStr}`,
                    description: `${params.description} (Parcela ${idx + 1}/${installments})`,
                    payment_method: params.paymentMethod,
                    received: true,
                    received_at: new Date().toISOString(),
                    category: 'patient_plan'
                };
            });
            await supabase.from('revenues').insert(rows);
        } else {
            const netAmt = Number((params.amount * (1 - feePct / 100)).toFixed(2));
            const descSuffix = installments > 1 ? ` (${installments}x)` : '';
            await supabase
                .from('revenues')
                .insert({
                    unit_id: params.unitId || null,
                    patient_id: params.patientId,
                    patient_plan_id: params.planId,
                    professional_id: params.professionalId || null,
                    amount: params.amount,
                    fee_percentage: feePct,
                    net_amount: netAmt,
                    date: params.date,
                    description: `${params.description}${descSuffix}`,
                    payment_method: params.paymentMethod,
                    received: true,
                    received_at: new Date().toISOString(),
                    category: 'patient_plan'
                });
        }
    },

    /**
     * Registra um pagamento avulso/abatimento parcial vinculado a um patient_plan
     * sem apagar lançamentos de caixa anteriores deste mesmo pacote.
     */
    async addPlanPaymentRevenue(params: {
        planId: string;
        patientId: string;
        unitId?: string;
        professionalId?: string | null;
        amount: number;
        date: string;
        description: string;
        paymentMethod: string;
    }): Promise<void> {
        if (!params.amount || params.amount <= 0) return;
        const feePct = getPaymentFeePercentage(params.paymentMethod);
        const netAmt = Number((params.amount * (1 - feePct / 100)).toFixed(2));
        const { error } = await supabase
            .from('revenues')
            .insert({
                unit_id: params.unitId || null,
                patient_id: params.patientId,
                patient_plan_id: params.planId,
                professional_id: params.professionalId || null,
                amount: params.amount,
                fee_percentage: feePct,
                net_amount: netAmt,
                date: params.date,
                description: params.description,
                payment_method: params.paymentMethod,
                received: true,
                received_at: new Date().toISOString(),
                category: 'patient_plan'
            });
        if (error) throw error;
    }
};

// =====================================================
// EMPLOYEE ADVANCES API (VALES E ADIANTAMENTOS)
// =====================================================

export const advancesApi = {
    async getAll(filters?: { professionalId?: string; unitId?: string; status?: string }): Promise<any[]> {
        let query = supabase
            .from('employee_advances')
            .select('*')
            .order('advance_date', { ascending: false });

        if (filters?.professionalId) {
            query = query.eq('professional_id', filters.professionalId);
        }
        if (filters?.unitId && filters.unitId !== 'ALL') {
            query = query.eq('unit_id', filters.unitId);
        }
        if (filters?.status) {
            query = query.eq('status', filters.status);
        }

        const { data, error } = await query;
        if (error) throw error;

        return data.map(d => ({
            id: d.id,
            professionalId: d.professional_id,
            unitId: d.unit_id,
            amount: Number(d.amount || 0),
            advanceDate: d.advance_date,
            description: d.description,
            paymentMethod: d.payment_method,
            status: d.status,
            deductedInPaymentId: d.deducted_in_payment_id,
            createdBy: d.created_by,
            createdAt: d.created_at
        }));
    },

    async create(advance: {
        professionalId: string;
        unitId?: string;
        amount: number;
        advanceDate: string;
        description?: string;
        paymentMethod?: string;
        createdBy?: string;
    }): Promise<any> {
        const { data, error } = await supabase
            .from('employee_advances')
            .insert({
                professional_id: advance.professionalId,
                unit_id: advance.unitId || null,
                amount: advance.amount,
                advance_date: advance.advanceDate,
                description: advance.description || null,
                payment_method: advance.paymentMethod || 'pix',
                status: 'pending',
                created_by: advance.createdBy || null
            })
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('employee_advances')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async markAsDeducted(ids: string[], paymentId: string): Promise<void> {
        if (!ids || ids.length === 0) return;
        const { error } = await supabase
            .from('employee_advances')
            .update({
                status: 'deducted',
                deducted_in_payment_id: paymentId
            })
            .in('id', ids);

        if (error) throw error;
    }
};

