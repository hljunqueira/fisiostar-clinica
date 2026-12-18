import { supabase } from '../lib/supabase';
import type {
    Unit, Professional, Patient, Session, Specialty,
    PlanTemplate, PlanModalityQuota, Announcement, SystemUser, SessionStatus,
    DaySchedule, Holiday, PermissionKey, AuditLogItem, AuditCategory,
    Agreement, PatientEvaluation, PatientEvolution, PatientEvolutionAudit,
    ContractTemplate, PatientContract, ClinicalTemplate, PainPoint,
    PatientDocument, PatientDocumentCategory
} from '../types';
import {
    isDummyParticularPlan,
    normalizeModalityName,
    findMatchingModalityQuotaIndex
} from '../utils/financialCalculations';

export { normalizeModalityName, findMatchingModalityQuotaIndex };

export interface SystemNotification {
    id: string;
    userId: string;
    title: string;
    message: string;
    read: boolean;
    type: 'info' | 'warning' | 'success' | 'error';
    createdAt: string;
}

// =====================================================
// --- Notifications API ---
export const notificationsApi = {
    async getMy(userId: string): Promise<SystemNotification[]> {
        const { data, error } = await supabase
            .from('notifications')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(50);

        if (error) throw error;
        return data.map(n => ({
            id: n.id,
            userId: n.user_id,
            title: n.title,
            message: n.message,
            read: n.read,
            type: n.type,
            createdAt: n.created_at
        }));
    },

    async markAsRead(id: string) {
        const { error } = await supabase
            .from('notifications')
            .update({ read: true })
            .eq('id', id);

        if (error) throw error;
    },

    async clearAll(userId: string) {
        // Option 1: Delete all
        // const { error } = await supabase.from('notifications').delete().eq('user_id', userId);

        // Option 2: Mark all as read (safer)
        const { error } = await supabase
            .from('notifications')
            .update({ read: true })
            .eq('user_id', userId);

        if (error) throw error;
    }
};

// --- Storage API ---
// =====================================================

// =====================================================
// UNITS API
// =====================================================

export const unitsApi = {
    async getAll(): Promise<Unit[]> {
        const { data: units, error } = await supabase
            .from('units')
            .select('*, unit_operating_hours(*), unit_holidays(*)');

        if (error) throw error;

        return units.map(unit => ({
            id: unit.id,
            name: unit.name,
            city: unit.city,
            specialties: [], // TODO: Add unit_specialties table if needed
            hasPool: unit.has_pool,
            isActive: unit.is_active,
            operatingHours: unit.unit_operating_hours?.map((oh: any) => ({
                day: oh.day,
                isOpen: Boolean(oh.is_open),
                start: oh.start_time ? String(oh.start_time).substring(0, 5) : '08:00',
                end: oh.end_time ? String(oh.end_time).substring(0, 5) : '18:00'
            })) || [],
            holidays: unit.unit_holidays?.map((h: any) => ({
                id: h.id,
                date: h.date,
                name: h.name
            })) || []
        }));
    },

    async create(unit: Omit<Unit, 'id'>): Promise<Unit> {
        const { data, error } = await supabase
            .from('units')
            .insert({
                name: unit.name,
                city: unit.city,
                has_pool: unit.hasPool,
                is_active: unit.isActive
            })
            .select()
            .single();

        if (error) throw error;

        // Insert operating hours if provided
        if (unit.operatingHours && unit.operatingHours.length > 0) {
            const { error: ohError } = await supabase.from('unit_operating_hours').insert(
                unit.operatingHours.map(oh => ({
                    unit_id: data.id,
                    day: oh.day,
                    is_open: Boolean(oh.isOpen),
                    start_time: oh.start && oh.start.trim() ? oh.start.substring(0, 5) : '08:00',
                    end_time: oh.end && oh.end.trim() ? oh.end.substring(0, 5) : '18:00'
                }))
            );
            if (ohError) {
                console.error('Error inserting operating hours:', ohError);
                throw ohError;
            }
        }

        return this.getById(data.id);
    },

    async getById(id: string): Promise<Unit> {
        const units = await this.getAll();
        if (id === 'ALL' || !id) {
            if (units.length > 0) return units[0];
            throw new Error('Unit not found');
        }
        const unit = units.find(u => u.id === id);
        if (!unit && units.length > 0) return units[0];
        if (!unit) throw new Error('Unit not found');
        return unit;
    },

    async update(id: string, updates: Partial<Unit>): Promise<Unit> {
        const fieldsToUpdate: any = {};
        if (updates.name !== undefined) fieldsToUpdate.name = updates.name;
        if (updates.city !== undefined) fieldsToUpdate.city = updates.city;
        if (updates.hasPool !== undefined) fieldsToUpdate.has_pool = updates.hasPool;
        if (updates.isActive !== undefined) fieldsToUpdate.is_active = updates.isActive;

        if (Object.keys(fieldsToUpdate).length > 0) {
            const { error } = await supabase
                .from('units')
                .update(fieldsToUpdate)
                .eq('id', id);

            if (error) throw error;
        }

        // Update operating hours: delete old and insert new
        if (updates.operatingHours) {
            // Delete existing operating hours
            const { error: delOhError } = await supabase
                .from('unit_operating_hours')
                .delete()
                .eq('unit_id', id);

            if (delOhError) console.error('Error deleting old operating hours:', delOhError);

            // Insert new operating hours
            if (updates.operatingHours.length > 0) {
                const { error: ohError } = await supabase
                    .from('unit_operating_hours')
                    .insert(
                        updates.operatingHours.map(oh => ({
                            unit_id: id,
                            day: oh.day,
                            is_open: Boolean(oh.isOpen),
                            start_time: oh.start && oh.start.trim() ? oh.start.substring(0, 5) : '08:00',
                            end_time: oh.end && oh.end.trim() ? oh.end.substring(0, 5) : '18:00'
                        }))
                    );
                if (ohError) {
                    console.error('Error updating operating hours:', ohError);
                    throw ohError;
                }
            }
        }

        // Update holidays: delete old and insert new
        if (updates.holidays) {
            // Delete existing holidays
            const { error: delHError } = await supabase
                .from('unit_holidays')
                .delete()
                .eq('unit_id', id);

            if (delHError) console.error('Error deleting old holidays:', delHError);

            // Insert new holidays
            if (updates.holidays.length > 0) {
                const { error: hError } = await supabase
                    .from('unit_holidays')
                    .insert(
                        updates.holidays.map(h => ({
                            unit_id: id,
                            date: h.date,
                            name: h.name
                        }))
                    );
                if (hError) {
                    console.error('Error updating holidays:', hError);
                    throw hError;
                }
            }
        }

        return this.getById(id);
    }
};

// =====================================================
// PROFESSIONALS API
// =====================================================

export const professionalsApi = {
    async getAll(): Promise<Professional[]> {
        const [profResult, servicesResult] = await Promise.all([
            supabase.from('professionals').select('*, professional_units(unit_id)'),
            supabase.from('professional_services').select('*')
        ]);

        if (profResult.error) throw profResult.error;

        const servicesByProf: Record<string, any[]> = {};
        if (servicesResult.data) {
            for (const s of servicesResult.data) {
                if (!servicesByProf[s.professional_id]) servicesByProf[s.professional_id] = [];
                servicesByProf[s.professional_id].push({
                    id: s.id,
                    professionalId: s.professional_id,
                    serviceName: s.service_name,
                    commissionType: s.commission_type || 'percentage',
                    commissionValue: Number(s.commission_value || 0)
                });
            }
        }

        return profResult.data.map(prof => ({
            id: prof.id,
            name: prof.name,
            email: prof.email || undefined,
            crf: prof.crf,
            specialty: prof.specialty,
            hourlyRate: Number(prof.hourly_rate || 0),
            unitIds: prof.professional_units?.map((pu: any) => pu.unit_id) || [],
            color: prof.color,
            avatarUrl: prof.avatar_url,
            personType: prof.person_type || 'PF',
            document: prof.document,
            pixKey: prof.pix_key,
            bankName: prof.bank_name,
            bankAgency: prof.bank_agency,
            bankAccount: prof.bank_account,
            roles: prof.roles || ['professional'],
            contractType: prof.contract_type || 'pj',
            baseSalary: Number(prof.base_salary || 0),
            clinicFeeType: prof.clinic_fee_type || 'none',
            clinicFeeValue: Number(prof.clinic_fee_value || 0),
            services: servicesByProf[prof.id] || []
        }));
    },

    async create(professional: Omit<Professional, 'id'>): Promise<Professional> {
        const { data, error } = await supabase
            .from('professionals')
            .insert({
                name: professional.name,
                email: professional.email || null,
                crf: professional.crf,
                specialty: professional.specialty,
                hourly_rate: professional.hourlyRate,
                color: professional.color,
                avatar_url: professional.avatarUrl,
                person_type: professional.personType || 'PF',
                document: professional.document || null,
                pix_key: professional.pixKey || null,
                bank_name: professional.bankName || null,
                bank_agency: professional.bankAgency || null,
                bank_account: professional.bankAccount || null,
                roles: professional.roles || ['professional'],
                contract_type: professional.contractType || 'pj',
                base_salary: professional.baseSalary || 0,
                clinic_fee_type: professional.clinicFeeType || 'none',
                clinic_fee_value: professional.clinicFeeValue || 0
            })
            .select()
            .single();

        if (error) throw error;

        // Link to units
        if (professional.unitIds && professional.unitIds.length > 0) {
            await supabase.from('professional_units').insert(
                professional.unitIds.map(unitId => ({
                    professional_id: data.id,
                    unit_id: unitId
                }))
            );
        }

        // Link services if provided
        if (professional.services && professional.services.length > 0) {
            await supabase.from('professional_services').insert(
                professional.services.map(s => ({
                    professional_id: data.id,
                    service_name: s.serviceName,
                    commission_type: s.commissionType,
                    commission_value: s.commissionValue
                }))
            );
        }

        return this.getById(data.id);
    },

    async getById(id: string): Promise<Professional> {
        const professionals = await this.getAll();
        const professional = professionals.find(p => p.id === id);
        if (!professional) throw new Error('Professional not found');
        return professional;
    },

    async update(id: string, updates: Partial<Professional>): Promise<Professional> {
        const updateData: any = {};
        if (updates.name !== undefined) updateData.name = updates.name;
        if (updates.email !== undefined) updateData.email = updates.email || null;
        if (updates.crf !== undefined) updateData.crf = updates.crf;
        if (updates.specialty !== undefined) updateData.specialty = updates.specialty;
        if (updates.hourlyRate !== undefined) updateData.hourly_rate = updates.hourlyRate;
        if (updates.color !== undefined) updateData.color = updates.color;
        if (updates.avatarUrl !== undefined) updateData.avatar_url = updates.avatarUrl;
        if (updates.personType !== undefined) updateData.person_type = updates.personType;
        if (updates.document !== undefined) updateData.document = updates.document;
        if (updates.pixKey !== undefined) updateData.pix_key = updates.pixKey;
        if (updates.bankName !== undefined) updateData.bank_name = updates.bankName;
        if (updates.bankAgency !== undefined) updateData.bank_agency = updates.bankAgency;
        if (updates.bankAccount !== undefined) updateData.bank_account = updates.bankAccount;
        if (updates.roles !== undefined) updateData.roles = updates.roles;
        if (updates.contractType !== undefined) updateData.contract_type = updates.contractType;
        if (updates.baseSalary !== undefined) updateData.base_salary = updates.baseSalary;
        if (updates.clinicFeeType !== undefined) updateData.clinic_fee_type = updates.clinicFeeType;
        if (updates.clinicFeeValue !== undefined) updateData.clinic_fee_value = updates.clinicFeeValue;

        if (Object.keys(updateData).length > 0) {
            const { error } = await supabase
                .from('professionals')
                .update(updateData)
                .eq('id', id);

            if (error) throw error;
        }

        // Update unit associations if provided
        if (updates.unitIds) {
            await supabase
                .from('professional_units')
                .delete()
                .eq('professional_id', id);

            if (updates.unitIds.length > 0) {
                await supabase.from('professional_units').insert(
                    updates.unitIds.map(unitId => ({
                        professional_id: id,
                        unit_id: unitId
                    }))
                );
            }
        }

        // Update services if provided
        if (updates.services !== undefined) {
            await supabase
                .from('professional_services')
                .delete()
                .eq('professional_id', id);

            if (updates.services.length > 0) {
                await supabase.from('professional_services').insert(
                    updates.services.map(s => ({
                        professional_id: id,
                        service_name: s.serviceName,
                        commission_type: s.commissionType,
                        commission_value: s.commissionValue
                    }))
                );
            }
        }

        return this.getById(id);
    },

    async saveServices(professionalId: string, services: any[]): Promise<void> {
        await supabase
            .from('professional_services')
            .delete()
            .eq('professional_id', professionalId);

        if (services.length > 0) {
            const { error } = await supabase.from('professional_services').insert(
                services.map(s => ({
                    professional_id: professionalId,
                    service_name: s.serviceName,
                    commission_type: s.commissionType,
                    commission_value: s.commissionValue
                }))
            );
            if (error) throw error;
        }
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('professionals')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async deleteAll(): Promise<void> {
        const { error } = await supabase
            .from('professionals')
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000');

        if (error) throw error;
    }
};

// =====================================================
// PATIENTS API
// =====================================================

const mapPatientFromDb = (p: any): Patient => ({
    id: p.id,
    name: p.name,
    unitId: p.unit_id,
    phone: p.phone || '',
    cpf: p.cpf || undefined,
    rg: p.rg || undefined,
    cns: p.cns || undefined,
    birthDate: p.birth_date || undefined,
    isSocialName: p.is_social_name || false,
    socialName: p.social_name || undefined,
    maritalStatus: p.marital_status || undefined,
    gender: p.gender || undefined,
    profession: p.profession || undefined,
    companyName: p.company_name || undefined,
    briefDiagnosis: p.brief_diagnosis || undefined,
    email: p.email || undefined,
    landlinePhone: p.landline_phone || undefined,
    contactPreference: p.contact_preference || 'whatsapp',
    allowReminders: p.allow_reminders !== undefined ? p.allow_reminders : true,
    reminderChannels: p.reminder_channels || { whatsapp: true, email: true, sms: false },
    insuranceCardNumber: p.insurance_card_number || undefined,
    insuranceCardExpiry: p.insurance_card_expiry || undefined,
    insuranceCardHolder: p.insurance_card_holder || undefined,
    country: p.country || 'Brasil',
    cep: p.cep || undefined,
    state: p.state || undefined,
    city: p.city || undefined,
    street: p.street || undefined,
    number: p.number || undefined,
    bairro: p.bairro || undefined,
    complement: p.complement || undefined,
    address: p.address || (p.street ? `${p.street}${p.number ? ', ' + p.number : ''}` : undefined),
    status: p.status || 'Active',
    photoUrl: p.photo_url || undefined,
    facialDescriptor: p.facial_descriptor || undefined,
    lastVisit: p.last_visit || undefined,
    agreementId: p.agreement_id || undefined,
    hasGuardian: p.has_guardian || false,
    guardianName: p.guardian_name || undefined,
    guardianRelationship: p.guardian_relationship || undefined,
    guardianCpf: p.guardian_cpf || undefined,
    guardianPhone: p.guardian_phone || undefined,
    guardianEmail: p.guardian_email || undefined,
    homeCareInstructions: p.home_care_instructions || undefined,
    referralSource: p.referral_source || undefined,
    referralDoctor: p.referral_doctor || undefined,
    plan: (() => {
        const sortedPlans = (p.patient_plans || []).slice().sort((a: any, b: any) => 
            new Date(b.created_at || b.payment_date || 0).getTime() - new Date(a.created_at || a.payment_date || 0).getTime()
        );
        const plan = sortedPlans[0];
        return plan ? {
            id: plan.id,
            name: plan.name,
            totalSessions: plan.total_sessions,
            remainingSessions: plan.remaining_sessions,
            expiresAt: plan.expires_at,
            totalPaid: plan.total_paid,
            amountPaid: plan.amount_paid !== undefined && plan.amount_paid !== null
                ? Number(plan.amount_paid)
                : (plan.payment_status === 'paid' ? Number(plan.total_paid || 0) : 0),
            paymentHistory: Array.isArray(plan.payment_history) ? plan.payment_history : [],
            paymentStatus: plan.payment_status,
            paymentDate: plan.payment_date,
            paymentMethod: plan.payment_method,
            professionalId: plan.professional_id || undefined,
            modalityQuotas: Array.isArray(plan.modality_quotas) ? plan.modality_quotas : undefined
        } : undefined;
    })()
});

export const patientsApi = {
    async getAll(unitId?: string): Promise<Patient[]> {
        let query = supabase
            .from('patients')
            .select('*, patient_plans(*)')
            .order('name', { ascending: true });

        if (unitId && unitId !== 'ALL') {
            query = query.eq('unit_id', unitId);
        }

        const { data: patients, error } = await query;

        if (error) throw error;

        return (patients || []).map(mapPatientFromDb);
    },

    /**
     * Consulta leve de pacientes para Agenda e Combobox (omite facial_descriptor, photo_url e campos extensos).
     */
    async getLightList(unitId?: string): Promise<Patient[]> {
        let query = supabase
            .from('patients')
            .select('id, name, unit_id, phone, landline_phone, cpf, birth_date, status, agreement_id, guardian_phone, guardian_cpf, patient_plans(id, name, total_sessions, remaining_sessions, expires_at, created_at, modality_quotas)')
            .order('name', { ascending: true });

        if (unitId && unitId !== 'ALL') {
            query = query.eq('unit_id', unitId);
        }

        const { data: patients, error } = await query;

        if (error) throw error;

        return (patients || []).map(mapPatientFromDb);
    },

    async create(patient: Omit<Patient, 'id'>): Promise<Patient> {
        const insertData: any = {
            name: patient.name,
            unit_id: patient.unitId || null,
            phone: patient.phone || null,
            cpf: patient.cpf || null,
            rg: patient.rg || null,
            cns: patient.cns || null,
            birth_date: patient.birthDate || null,
            is_social_name: patient.isSocialName || false,
            social_name: patient.socialName || null,
            marital_status: patient.maritalStatus || null,
            gender: patient.gender || null,
            profession: patient.profession || null,
            company_name: patient.companyName || null,
            brief_diagnosis: patient.briefDiagnosis || null,
            email: patient.email || null,
            landline_phone: patient.landlinePhone || null,
            contact_preference: patient.contactPreference || 'whatsapp',
            allow_reminders: patient.allowReminders !== undefined ? patient.allowReminders : true,
            reminder_channels: patient.reminderChannels || { whatsapp: true, email: true, sms: false },
            insurance_card_number: patient.insuranceCardNumber || null,
            insurance_card_expiry: patient.insuranceCardExpiry || null,
            insurance_card_holder: patient.insuranceCardHolder || null,
            country: patient.country || 'Brasil',
            cep: patient.cep || null,
            state: patient.state || null,
            city: patient.city || null,
            street: patient.street || null,
            number: patient.number || null,
            bairro: patient.bairro || null,
            complement: patient.complement || null,
            address: patient.address || (patient.street ? `${patient.street}${patient.number ? ', ' + patient.number : ''}` : null),
            status: patient.status || 'Active',
            photo_url: patient.photoUrl || null,
            facial_descriptor: patient.facialDescriptor || null,
            last_visit: patient.lastVisit || null,
            agreement_id: patient.agreementId || null,
            has_guardian: patient.hasGuardian || false,
            guardian_name: patient.guardianName || null,
            guardian_relationship: patient.guardianRelationship || null,
            guardian_cpf: patient.guardianCpf || null,
            guardian_phone: patient.guardianPhone || null,
            guardian_email: patient.guardianEmail || null,
            home_care_instructions: patient.homeCareInstructions || null,
            referral_source: patient.referralSource || null,
            referral_doctor: patient.referralDoctor || null
        };

        const { data, error } = await supabase
            .from('patients')
            .insert(insertData)
            .select('*, patient_plans(*)')
            .single();

        if (error) throw error;

        // Create patient plan only if it is a real plan (ignore empty 'Particular / Avulso' placeholders)
        if (patient.plan && !isDummyParticularPlan(patient.plan)) {
            const { error: planError } = await supabase.from('patient_plans').insert({
                patient_id: data.id,
                name: patient.plan.name,
                total_sessions: patient.plan.totalSessions || 0,
                remaining_sessions: patient.plan.remainingSessions !== undefined ? patient.plan.remainingSessions : (patient.plan.totalSessions || 0),
                expires_at: patient.plan.expiresAt || null,
                total_paid: patient.plan.totalPaid || 0,
                payment_status: patient.plan.paymentStatus || 'pending',
                payment_date: patient.plan.paymentDate || null,
                payment_method: patient.plan.paymentMethod || null,
                modality_quotas: patient.plan.modalityQuotas && patient.plan.modalityQuotas.length > 0 ? patient.plan.modalityQuotas : null
            });

            if (planError) {
                console.error('Error creating patient plan:', planError);
            }
        }

        return this.getById(data.id);
    },

    async getById(id: string): Promise<Patient> {
        const { data: patient, error } = await supabase
            .from('patients')
            .select('*, patient_plans(*)')
            .eq('id', id)
            .single();

        if (error || !patient) throw error || new Error('Patient not found');

        return mapPatientFromDb(patient);
    },

    async update(id: string, updates: Partial<Patient>): Promise<Patient> {
        const updateData: any = {};
        if (updates.name !== undefined) updateData.name = updates.name;
        if (updates.unitId !== undefined) updateData.unit_id = updates.unitId || null;
        if (updates.phone !== undefined) updateData.phone = updates.phone || null;
        if (updates.cpf !== undefined) updateData.cpf = updates.cpf || null;
        if (updates.rg !== undefined) updateData.rg = updates.rg || null;
        if (updates.cns !== undefined) updateData.cns = updates.cns || null;
        if (updates.birthDate !== undefined) updateData.birth_date = updates.birthDate || null;
        if (updates.isSocialName !== undefined) updateData.is_social_name = updates.isSocialName;
        if (updates.socialName !== undefined) updateData.social_name = updates.socialName || null;
        if (updates.maritalStatus !== undefined) updateData.marital_status = updates.maritalStatus || null;
        if (updates.gender !== undefined) updateData.gender = updates.gender || null;
        if (updates.profession !== undefined) updateData.profession = updates.profession || null;
        if (updates.companyName !== undefined) updateData.company_name = updates.companyName || null;
        if (updates.briefDiagnosis !== undefined) updateData.brief_diagnosis = updates.briefDiagnosis || null;
        if (updates.email !== undefined) updateData.email = updates.email || null;
        if (updates.landlinePhone !== undefined) updateData.landline_phone = updates.landlinePhone || null;
        if (updates.contactPreference !== undefined) updateData.contact_preference = updates.contactPreference || 'whatsapp';
        if (updates.allowReminders !== undefined) updateData.allow_reminders = updates.allowReminders;
        if (updates.reminderChannels !== undefined) updateData.reminder_channels = updates.reminderChannels;
        if (updates.insuranceCardNumber !== undefined) updateData.insurance_card_number = updates.insuranceCardNumber || null;
        if (updates.insuranceCardExpiry !== undefined) updateData.insurance_card_expiry = updates.insuranceCardExpiry || null;
        if (updates.insuranceCardHolder !== undefined) updateData.insurance_card_holder = updates.insuranceCardHolder || null;
        if (updates.country !== undefined) updateData.country = updates.country || 'Brasil';
        if (updates.cep !== undefined) updateData.cep = updates.cep || null;
        if (updates.state !== undefined) updateData.state = updates.state || null;
        if (updates.city !== undefined) updateData.city = updates.city || null;
        if (updates.street !== undefined) updateData.street = updates.street || null;
        if (updates.number !== undefined) updateData.number = updates.number || null;
        if (updates.bairro !== undefined) updateData.bairro = updates.bairro || null;
        if (updates.complement !== undefined) updateData.complement = updates.complement || null;
        if (updates.address !== undefined) updateData.address = updates.address || null;
        if (updates.status !== undefined) updateData.status = updates.status;
        if (updates.photoUrl !== undefined) updateData.photo_url = updates.photoUrl || null;
        if (updates.facialDescriptor !== undefined) updateData.facial_descriptor = updates.facialDescriptor || null;
        if (updates.lastVisit !== undefined) updateData.last_visit = updates.lastVisit || null;
        if (updates.agreementId !== undefined) updateData.agreement_id = updates.agreementId || null;
        if (updates.hasGuardian !== undefined) updateData.has_guardian = updates.hasGuardian;
        if (updates.guardianName !== undefined) updateData.guardian_name = updates.guardianName || null;
        if (updates.guardianRelationship !== undefined) updateData.guardian_relationship = updates.guardianRelationship || null;
        if (updates.guardianCpf !== undefined) updateData.guardian_cpf = updates.guardianCpf || null;
        if (updates.guardianPhone !== undefined) updateData.guardian_phone = updates.guardianPhone || null;
        if (updates.guardianEmail !== undefined) updateData.guardian_email = updates.guardianEmail || null;
        if (updates.homeCareInstructions !== undefined) updateData.home_care_instructions = updates.homeCareInstructions || null;
        if (updates.referralSource !== undefined) updateData.referral_source = updates.referralSource || null;
        if (updates.referralDoctor !== undefined) updateData.referral_doctor = updates.referralDoctor || null;

        if (Object.keys(updateData).length > 0) {
            const { error } = await supabase
                .from('patients')
                .update(updateData)
                .eq('id', id);

            if (error) throw error;
        }

        // Update plan if provided (ignore empty 'Particular / Avulso' placeholders)
        if (updates.plan && !isDummyParticularPlan(updates.plan)) {
            const { data: existingPlans } = await supabase
                .from('patient_plans')
                .select('id')
                .eq('patient_id', id)
                .order('created_at', { ascending: false })
                .limit(1);

            const existingPlan = existingPlans && existingPlans.length > 0 ? existingPlans[0] : null;

            if (existingPlan) {
                await supabase
                    .from('patient_plans')
                    .update({
                        name: updates.plan.name,
                        total_sessions: updates.plan.totalSessions || 0,
                        remaining_sessions: updates.plan.remainingSessions !== undefined ? updates.plan.remainingSessions : 0,
                        expires_at: updates.plan.expiresAt || null,
                        total_paid: updates.plan.totalPaid || 0,
                        payment_status: updates.plan.paymentStatus || 'pending',
                        payment_date: updates.plan.paymentDate || null,
                        payment_method: updates.plan.paymentMethod || null,
                        ...(updates.plan.modalityQuotas !== undefined ? { modality_quotas: updates.plan.modalityQuotas && updates.plan.modalityQuotas.length > 0 ? updates.plan.modalityQuotas : null } : {})
                    })
                    .eq('id', existingPlan.id);
            } else {
                await supabase.from('patient_plans').insert({
                    patient_id: id,
                    name: updates.plan.name,
                    total_sessions: updates.plan.totalSessions || 0,
                    remaining_sessions: updates.plan.remainingSessions !== undefined ? updates.plan.remainingSessions : 0,
                    expires_at: updates.plan.expiresAt || null,
                    total_paid: updates.plan.totalPaid || 0,
                    payment_status: updates.plan.paymentStatus || 'pending',
                    payment_date: updates.plan.paymentDate || null,
                    payment_method: updates.plan.paymentMethod || null,
                    modality_quotas: updates.plan.modalityQuotas && updates.plan.modalityQuotas.length > 0 ? updates.plan.modalityQuotas : null
                });
            }
        }

        return this.getById(id);
    },

    async delete(id: string): Promise<void> {
        // Remove dependent child records safely to prevent foreign key errors
        await Promise.allSettled([
            supabase.from('patient_plans').delete().eq('patient_id', id),
            supabase.from('sessions').delete().eq('patient_id', id),
            supabase.from('evaluations').delete().eq('patient_id', id),
            supabase.from('evolutions').delete().eq('patient_id', id),
            supabase.from('contracts').delete().eq('patient_id', id),
            supabase.from('checkins').delete().eq('patient_id', id),
            supabase.from('revenues').delete().eq('patient_id', id),
            supabase.from('financial_transactions').delete().eq('patient_id', id)
        ]);

        const { error } = await supabase
            .from('patients')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async deleteAll(): Promise<void> {
        const { error } = await supabase
            .from('patients')
            .delete()
            .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all

        if (error) throw error;
    }
};

// =====================================================
// SESSIONS API
// =====================================================

export const sessionsApi = {
    async getAll(filters?: { patientId?: string; professionalId?: string; unitId?: string; startDate?: string; endDate?: string }): Promise<Session[]> {
        let query = supabase
            .from('sessions')
            .select('*')
            .order('date', { ascending: true })
            .order('time', { ascending: true });

        if (filters?.patientId) {
            query = query.eq('patient_id', filters.patientId);
        }
        if (filters?.professionalId) {
            query = query.eq('professional_id', filters.professionalId);
        }
        if (filters?.unitId && filters.unitId !== 'ALL') {
            query = query.eq('unit_id', filters.unitId);
        }
        if (filters?.startDate) {
            query = query.gte('date', filters.startDate);
        }
        if (filters?.endDate) {
            query = query.lte('date', filters.endDate);
        }

        const { data: sessions, error } = await query;

        if (error) throw error;

        return sessions.map(session => ({
            id: session.id,
            patientId: session.patient_id,
            professionalId: session.professional_id,
            unitId: session.unit_id,
            date: session.date,
            time: session.time,
            duration: session.duration_minutes || 30,
            type: session.type,
            status: session.status as SessionStatus,
            notes: session.notes,
            signed: session.signed,
            isOutsidePlan: session.is_outside_plan,
            price: session.price,
            signatureUrl: session.signature_url,
            agreementId: session.agreement_id,
            isLateCancellation: session.is_late_cancellation ?? false,
            packageSessionNumber: session.package_session_number,
            packageTotalSessions: session.package_total_sessions
        }));
    },

    async getByDate(date: string): Promise<Session[]> {
        const { data: sessions, error } = await supabase
            .from('sessions')
            .select('*')
            .eq('date', date)
            .order('time', { ascending: true });

        if (error) throw error;

        return sessions.map(session => ({
            id: session.id,
            patientId: session.patient_id,
            professionalId: session.professional_id,
            unitId: session.unit_id,
            date: session.date,
            time: session.time,
            duration: session.duration_minutes || 30,
            type: session.type,
            status: session.status as SessionStatus,
            notes: session.notes,
            signed: session.signed,
            isOutsidePlan: session.is_outside_plan,
            price: session.price,
            signatureUrl: session.signature_url,
            agreementId: session.agreement_id,
            isLateCancellation: session.is_late_cancellation ?? false,
            packageSessionNumber: session.package_session_number,
            packageTotalSessions: session.package_total_sessions
        }));
    },

    async create(session: Omit<Session, 'id'>): Promise<Session> {
        // Verifica duplicidade ativa (mesmo paciente + profissional + data + hora)
        if (session.patientId && session.professionalId && session.date && session.time && session.status !== 'Cancelada') {
            const { data: existing } = await supabase
                .from('sessions')
                .select('id, time')
                .eq('patient_id', session.patientId)
                .eq('professional_id', session.professionalId)
                .eq('date', session.date)
                .neq('status', 'Cancelada');
            const targetHHMM = session.time.slice(0, 5);
            if ((existing || []).some((row: any) => (row.time || '').slice(0, 5) === targetHHMM)) {
                throw new Error('Este paciente já possui agendamento com este profissional neste dia e horário.');
            }
        }

        const { data, error } = await supabase
            .from('sessions')
            .insert({
                patient_id: session.patientId,
                professional_id: session.professionalId,
                unit_id: session.unitId,
                date: session.date,
                time: session.time,
                duration_minutes: session.duration || 30,
                type: session.type,
                status: session.status,
                notes: session.notes || null,
                signed: session.signed ?? false,
                is_outside_plan: session.isOutsidePlan ?? false,
                price: session.price || null,
                signature_url: session.signatureUrl,
                agreement_id: session.agreementId || null,
                is_late_cancellation: session.isLateCancellation ?? false,
                package_session_number: session.packageSessionNumber || null,
                package_total_sessions: session.packageTotalSessions || null
            })
            .select()
            .single();

        if (error) {
            if ((error as any).code === '23505') {
                throw new Error('Este paciente já possui agendamento com este profissional neste dia e horário.');
            }
            throw error;
        }

        return {
            id: data.id,
            patientId: data.patient_id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            date: data.date,
            time: data.time,
            duration: data.duration_minutes || 30,
            type: data.type,
            status: data.status,
            notes: data.notes || '',
            signed: data.signed,
            isOutsidePlan: data.is_outside_plan,
            price: data.price,
            signatureUrl: data.signature_url,
            agreementId: data.agreement_id,
            isLateCancellation: data.is_late_cancellation ?? false,
            packageSessionNumber: data.package_session_number,
            packageTotalSessions: data.package_total_sessions
        };
    },

    async createMany(sessionsList: Omit<Session, 'id'>[]): Promise<Session[]> {
        if (sessionsList.length === 0) return [];

        const makeKey = (pid: string, profId: string, d: string, t: string) =>
            `${pid}|${profId}|${d}|${(t || '').slice(0, 5)}`;

        // 1. Deduplica dentro do próprio lote
        const seenInBatch = new Set<string>();
        const uniqueBatch = sessionsList.filter(s => {
            const key = makeKey(s.patientId, s.professionalId, s.date, s.time);
            if (seenInBatch.has(key)) return false;
            seenInBatch.add(key);
            return true;
        });

        // 2. Consulta horários ativos já existentes no banco para pular duplicatas
        const patientIds = Array.from(new Set(uniqueBatch.map(s => s.patientId).filter(Boolean)));
        const dates = uniqueBatch.map(s => s.date).filter(Boolean).sort();
        const existingKeys = new Set<string>();

        if (patientIds.length > 0 && dates.length > 0) {
            const { data: existingRows } = await supabase
                .from('sessions')
                .select('patient_id, professional_id, date, time')
                .in('patient_id', patientIds)
                .gte('date', dates[0])
                .lte('date', dates[dates.length - 1])
                .neq('status', 'Cancelada');

            for (const row of existingRows || []) {
                existingKeys.add(makeKey(row.patient_id, row.professional_id || '', row.date, row.time || ''));
            }
        }

        const filteredBatch = uniqueBatch.filter(s => {
            if (s.status === 'Cancelada') return true;
            return !existingKeys.has(makeKey(s.patientId, s.professionalId, s.date, s.time));
        });

        if (filteredBatch.length === 0) return [];

        const rows = filteredBatch.map(session => ({
            patient_id: session.patientId,
            professional_id: session.professionalId,
            unit_id: session.unitId,
            date: session.date,
            time: session.time,
            duration_minutes: session.duration || 30,
            type: session.type,
            status: session.status,
            notes: session.notes || null,
            signed: session.signed ?? false,
            is_outside_plan: session.isOutsidePlan ?? false,
            price: session.price || null,
            signature_url: session.signatureUrl,
            agreement_id: session.agreementId || null,
            is_late_cancellation: session.isLateCancellation ?? false,
            package_session_number: session.packageSessionNumber || null,
            package_total_sessions: session.packageTotalSessions || null
        }));

        const { data, error } = await supabase
            .from('sessions')
            .insert(rows)
            .select();

        if (error) {
            if ((error as any).code === '23505') {
                throw new Error('Alguns horários já estavam agendados para este paciente/profissional.');
            }
            throw error;
        }

        return (data || []).map((row: any) => ({
            id: row.id,
            patientId: row.patient_id,
            professionalId: row.professional_id,
            unitId: row.unit_id,
            date: row.date,
            time: row.time,
            duration: row.duration_minutes || 30,
            type: row.type,
            status: row.status as SessionStatus,
            notes: row.notes || '',
            signed: row.signed,
            isOutsidePlan: row.is_outside_plan,
            price: row.price,
            signatureUrl: row.signature_url,
            agreementId: row.agreement_id,
            isLateCancellation: row.is_late_cancellation ?? false,
            packageSessionNumber: row.package_session_number,
            packageTotalSessions: row.package_total_sessions
        }));
    },

    async update(id: string, updates: Partial<Session>): Promise<Session> {
        let prevSession: { status?: string; patient_id?: string; type?: string; is_outside_plan?: boolean } | null = null;
        if (updates.status !== undefined) {
            const { data: existing } = await supabase
                .from('sessions')
                .select('status, patient_id, type, is_outside_plan')
                .eq('id', id)
                .single();
            prevSession = existing || null;
        }

        const updateData: any = {};
        if (updates.patientId !== undefined) updateData.patient_id = updates.patientId;
        if (updates.professionalId !== undefined) updateData.professional_id = updates.professionalId;
        if (updates.unitId !== undefined) updateData.unit_id = updates.unitId;
        if (updates.date !== undefined) updateData.date = updates.date;
        if (updates.time !== undefined) updateData.time = updates.time;
        if (updates.duration !== undefined) updateData.duration_minutes = updates.duration;
        if (updates.type !== undefined) updateData.type = updates.type;
        if (updates.status !== undefined) updateData.status = updates.status;
        if (updates.notes !== undefined) updateData.notes = updates.notes;
        if (updates.signed !== undefined) updateData.signed = updates.signed;
        if (updates.isOutsidePlan !== undefined) updateData.is_outside_plan = updates.isOutsidePlan;
        if (updates.price !== undefined) updateData.price = updates.price;
        if (updates.signatureUrl !== undefined) updateData.signature_url = updates.signatureUrl;
        if (updates.agreementId !== undefined) updateData.agreement_id = updates.agreementId;
        if (updates.isLateCancellation !== undefined) updateData.is_late_cancellation = updates.isLateCancellation;
        if (updates.packageSessionNumber !== undefined) updateData.package_session_number = updates.packageSessionNumber;
        if (updates.packageTotalSessions !== undefined) updateData.package_total_sessions = updates.packageTotalSessions;

        const { data, error } = await supabase
            .from('sessions')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        // Baixa / estorno automático por modalidade ao marcar ou desmarcar 'Realizada'
        if (prevSession && updates.status !== undefined && !data.is_outside_plan) {
            const wasCompleted = prevSession.status === 'Realizada';
            const isNowCompleted = data.status === 'Realizada';
            if (!wasCompleted && isNowCompleted) {
                patientPlansApi.deductSessionByModality(data.patient_id, data.type, -1).catch(err => {
                    console.warn('Falha ao descontar saldo do plano:', err);
                });
            } else if (wasCompleted && !isNowCompleted) {
                patientPlansApi.deductSessionByModality(data.patient_id, data.type, +1).catch(err => {
                    console.warn('Falha ao estornar saldo do plano:', err);
                });
            }
        }

        return {
            id: data.id,
            patientId: data.patient_id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            date: data.date,
            time: data.time,
            duration: data.duration_minutes || 30,
            type: data.type,
            status: data.status,
            notes: data.notes,
            signed: data.signed,
            isOutsidePlan: data.is_outside_plan,
            price: data.price,
            signatureUrl: data.signature_url,
            agreementId: data.agreement_id,
            isLateCancellation: data.is_late_cancellation ?? false,
            packageSessionNumber: data.package_session_number,
            packageTotalSessions: data.package_total_sessions
        };
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('sessions')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async deleteMany(ids: string[]): Promise<void> {
        if (!ids || ids.length === 0) return;
        const { error } = await supabase
            .from('sessions')
            .delete()
            .in('id', ids);

        if (error) throw error;
    }
};

// =====================================================
// PLAN TEMPLATES API
// =====================================================

export const specialtiesApi = {
    async getAll(): Promise<Specialty[]> {
        const { data, error } = await supabase
            .from('specialties')
            .select('*')
            .order('name', { ascending: true });

        if (error) throw error;

        return data.map(s => ({
            id: s.id,
            name: s.name,
            active: s.active
        }));
    },

    async create(name: string): Promise<Specialty> {
        const { data, error } = await supabase
            .from('specialties')
            .insert({ name, active: true })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            active: data.active
        };
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('specialties')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

export const planTemplatesApi = {
    async getAll(unitId?: string): Promise<PlanTemplate[]> {
        let query = supabase
            .from('plan_templates')
            .select('*')
            .order('name', { ascending: true });

        if (unitId && unitId !== 'ALL') {
            query = query.or(`unit_id.is.null,unit_id.eq.${unitId}`);
        }

        const { data, error } = await query;

        if (error) throw error;

        return data.map(pt => ({
            id: pt.id,
            name: pt.name,
            specialtyId: pt.specialty_id,
            unitId: pt.unit_id || null,
            sessions: pt.sessions,
            price: Number(pt.price || 0),
            description: pt.description,
            active: pt.active,
            autoRenew: pt.auto_renew,
            alertDaysBefore: pt.alert_days_before,
            financialLaunchType: pt.financial_launch_type,
            commissionType: pt.commission_type,
            commissionValue: pt.commission_value,
            modalityQuotas: Array.isArray(pt.modality_quotas) ? pt.modality_quotas : undefined
        }));
    },

    async create(template: Omit<PlanTemplate, 'id'>): Promise<PlanTemplate> {
        const { data, error } = await supabase
            .from('plan_templates')
            .insert({
                name: template.name,
                specialty_id: template.specialtyId || null,
                unit_id: template.unitId || null,
                sessions: template.sessions,
                price: template.price,
                description: template.description,
                active: template.active,
                auto_renew: template.autoRenew || 'none',
                alert_days_before: template.alertDaysBefore ?? 7,
                financial_launch_type: template.financialLaunchType || 'total',
                commission_type: template.commissionType || 'none',
                commission_value: template.commissionValue || 0,
                modality_quotas: template.modalityQuotas && template.modalityQuotas.length > 0 ? template.modalityQuotas : null
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            specialtyId: data.specialty_id,
            unitId: data.unit_id || null,
            sessions: data.sessions,
            price: Number(data.price || 0),
            description: data.description,
            active: data.active,
            autoRenew: data.auto_renew,
            alertDaysBefore: data.alert_days_before,
            financialLaunchType: data.financial_launch_type,
            commissionType: data.commission_type,
            commissionValue: data.commission_value,
            modalityQuotas: Array.isArray(data.modality_quotas) ? data.modality_quotas : undefined
        };
    },

    async update(id: string, updates: Partial<PlanTemplate>): Promise<PlanTemplate> {
        const updateData: any = {};
        if (updates.name !== undefined) updateData.name = updates.name;
        if (updates.specialtyId !== undefined) updateData.specialty_id = updates.specialtyId || null;
        if (updates.unitId !== undefined) updateData.unit_id = updates.unitId || null;
        if (updates.sessions !== undefined) updateData.sessions = updates.sessions;
        if (updates.price !== undefined) updateData.price = updates.price;
        if (updates.description !== undefined) updateData.description = updates.description;
        if (updates.active !== undefined) updateData.active = updates.active;
        if (updates.autoRenew !== undefined) updateData.auto_renew = updates.autoRenew;
        if (updates.alertDaysBefore !== undefined) updateData.alert_days_before = updates.alertDaysBefore;
        if (updates.financialLaunchType !== undefined) updateData.financial_launch_type = updates.financialLaunchType;
        if (updates.commissionType !== undefined) updateData.commission_type = updates.commissionType;
        if (updates.commissionValue !== undefined) updateData.commission_value = updates.commissionValue;
        if (updates.modalityQuotas !== undefined) {
            updateData.modality_quotas = updates.modalityQuotas && updates.modalityQuotas.length > 0 ? updates.modalityQuotas : null;
        }

        const { data, error } = await supabase
            .from('plan_templates')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            specialtyId: data.specialty_id,
            unitId: data.unit_id || null,
            sessions: data.sessions,
            price: Number(data.price || 0),
            description: data.description,
            active: data.active,
            autoRenew: data.auto_renew,
            alertDaysBefore: data.alert_days_before,
            financialLaunchType: data.financial_launch_type,
            commissionType: data.commission_type,
            commissionValue: data.commission_value,
            modalityQuotas: Array.isArray(data.modality_quotas) ? data.modality_quotas : undefined
        };
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('plan_templates')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

// =====================================================
// ANNOUNCEMENTS API
// =====================================================

export const announcementsApi = {
    async getAll(): Promise<Announcement[]> {
        const { data, error } = await supabase
            .from('announcements')
            .select('*')
            .order('date', { ascending: false });

        if (error) throw error;

        return data.map(a => ({
            id: a.id,
            title: a.title,
            message: a.message,
            type: a.type,
            date: a.date,
            targetRole: a.target_role,
            targetProfessionalId: a.target_professional_id
        }));
    },

    async create(announcement: Omit<Announcement, 'id'>): Promise<Announcement> {
        const { data, error } = await supabase
            .from('announcements')
            .insert({
                title: announcement.title,
                message: announcement.message,
                type: announcement.type,
                date: announcement.date,
                target_role: announcement.targetRole,
                target_professional_id: announcement.targetProfessionalId || null
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            title: data.title,
            message: data.message,
            type: data.type,
            date: data.date,
            targetRole: data.target_role,
            targetProfessionalId: data.target_professional_id
        };
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('announcements')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

// =====================================================
// SYSTEM USERS API
// =====================================================

export const systemUsersApi = {
    async create(user: Omit<SystemUser, 'id'>): Promise<SystemUser> {
        // Note: This creates a system user record only. 
        // For real auth, they would need an auth.users entry (handled by demo_users.sql or auth signup).
        // For seeded secretaries, we just want them to appear in the list.
        const { data, error } = await supabase
            .from('system_users')
            .insert({
                name: user.name,
                email: user.email,
                role: user.role,
                unit_id: user.unitId ? user.unitId : null,
                avatar_url: user.avatarUrl
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            email: data.email,
            role: data.role,
            unitId: data.unit_id,
            avatarUrl: data.avatar_url,
            customPermissions: data.custom_permissions || []
        };
    },

    async getAll(): Promise<SystemUser[]> {
        const { data, error } = await supabase
            .from('system_users')
            .select('*')
            .order('name', { ascending: true });

        if (error) throw error;

        return data.map(u => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            unitId: u.unit_id,
            avatarUrl: u.avatar_url,
            customPermissions: u.custom_permissions || []
        }));
    },

    async getByEmail(email: string): Promise<SystemUser | null> {
        const cleanEmail = (email || '').trim().toLowerCase();
        if (!cleanEmail) return null;

        const { data, error } = await supabase
            .from('system_users')
            .select('*')
            .ilike('email', cleanEmail)
            .maybeSingle();

        if (error) {
            console.error('Error fetching system user by email:', error);
            return null;
        }

        if (!data) return null;

        return {
            id: data.id,
            name: data.name,
            email: data.email,
            role: data.role,
            unitId: data.unit_id,
            avatarUrl: data.avatar_url,
            customPermissions: data.custom_permissions || []
        };
    },

    async getById(id: string): Promise<SystemUser | null> {
        const { data, error } = await supabase
            .from('system_users')
            .select('*')
            .eq('id', id)
            .single();

        if (error) {
            if (error.code === 'PGRST116') return null;
            throw error;
        }

        return {
            id: data.id,
            name: data.name,
            email: data.email,
            role: data.role,
            unitId: data.unit_id,
            avatarUrl: data.avatar_url,
            customPermissions: data.custom_permissions || []
        };
    },

    async updatePermissions(userId: string, permissions: PermissionKey[]): Promise<void> {
        const { error } = await supabase
            .from('system_users')
            .update({ custom_permissions: permissions })
            .eq('id', userId);

        if (error) throw error;
    },

    async update(id: string, updates: Partial<SystemUser>): Promise<SystemUser> {
        const payload: any = {};
        if (updates.name !== undefined) payload.name = updates.name;
        if (updates.email !== undefined) payload.email = updates.email;
        if (updates.role !== undefined) payload.role = updates.role;
        if (updates.unitId !== undefined) payload.unit_id = updates.unitId ? updates.unitId : null;
        if (updates.avatarUrl !== undefined) payload.avatar_url = updates.avatarUrl;

        const { error } = await supabase
            .from('system_users')
            .update(payload)
            .eq('id', id);

        if (error) throw error;

        const updatedUser = await this.getById(id);
        if (!updatedUser) throw new Error('User not found after update');
        return updatedUser;
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('system_users')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async deleteAllSecretaries(): Promise<void> {
        const { error } = await supabase
            .from('system_users')
            .delete()
            .eq('role', 'secretary');

        if (error) throw error;
    }
};

export const infraMetricsApi = {
    async getHealth() {
        const start = performance.now();
        const { count: sessionsCount } = await supabase.from('sessions').select('*', { count: 'exact', head: true });
        const latency = Math.round(performance.now() - start);

        const { count: patientsCount } = await supabase.from('patients').select('*', { count: 'exact', head: true });
        const { count: professionalsCount } = await supabase.from('professionals').select('*', { count: 'exact', head: true });
        const { count: usersCount } = await supabase.from('system_users').select('*', { count: 'exact', head: true });
        const { count: paymentsCount } = await supabase.from('payments').select('*', { count: 'exact', head: true });

        return {
            latencyMs: latency,
            vpsHost: 'mdr-vps',
            diskUsedGb: 64,
            diskTotalGb: 99,
            diskUsedPercent: 68,
            counts: {
                sessions: sessionsCount || 0,
                patients: patientsCount || 0,
                professionals: professionalsCount || 0,
                systemUsers: usersCount || 0,
                payments: paymentsCount || 0
            },
            services: [
                { name: 'PostgreSQL 15 (supabase-db-fisiostar)', status: 'online', details: 'Saudável - Porta 5435/5432' },
                { name: 'Supabase Kong API Gateway', status: 'online', details: 'Porta 8020 (SSL/Active)' },
                { name: 'PostgREST API Engine', status: 'online', details: 'Porta 3000 (Active)' },
                { name: 'GoTrue Auth Service', status: 'online', details: 'Autenticação JWT' },
                { name: 'Caddy Reverse Proxy', status: 'online', details: 'HTTPS fisiostarclinica.com.br' }
            ]
        };
    }
};

export const managerMetricsApi = {
    async getStats(unitId?: string) {
        let sessionsQuery = supabase.from('sessions').select('*');
        let patientsQuery = supabase.from('patients').select('*, patient_plans(*)');

        if (unitId && unitId !== 'ALL') {
            sessionsQuery = sessionsQuery.eq('unit_id', unitId);
            patientsQuery = patientsQuery.eq('unit_id', unitId);
        }

        const [{ data: sessions }, { data: patients }] = await Promise.all([
            sessionsQuery,
            patientsQuery
        ]);

        const allSessions = sessions || [];
        const allPatients = patients || [];

        // Filtra pelo mês corrente (YYYY-MM) para precisão da gestão mensal
        const currentMonth = new Date().toISOString().substring(0, 7);
        const monthSessions = allSessions.filter(s => s.date && s.date.startsWith(currentMonth));

        const totalSessions = monthSessions.length;
        const completedSessions = monthSessions.filter(s => s.status === 'Realizada').length;
        const noShowSessions = monthSessions.filter(s => s.status === 'Falta').length;
        const cancelledSessions = monthSessions.filter(s => s.status === 'Cancelada').length;
        const confirmedSessions = monthSessions.filter(s => s.status === 'Confirmada').length;
        const scheduledSessions = monthSessions.filter(s => s.status === 'Agendada').length;

        // Aproveitamento real da agenda: (Realizadas + Confirmadas) / Total Efetivo no mês
        const totalEffective = totalSessions - cancelledSessions;
        const occupancyRate = totalEffective > 0
            ? Math.min(100, Math.round(((completedSessions + confirmedSessions) / totalEffective) * 100))
            : (totalSessions > 0 ? 0 : 0);

        // Pacientes ativos com planos reais próximos do fim (<= 2 sessões restantes)
        const patientsNeedingRenewal = allPatients
            .map(p => {
                const rawPlans = Array.isArray((p as any).patient_plans)
                    ? [...(p as any).patient_plans].sort((a: any, b: any) =>
                        new Date(b.created_at || b.payment_date || 0).getTime() - new Date(a.created_at || a.payment_date || 0).getTime()
                    )
                    : [];
                const plan = rawPlans[0] || (p as any).plan;
                if (!plan || isDummyParticularPlan(plan)) return null;
                const totalSess = Number(plan.total_sessions ?? plan.totalSessions ?? 0);
                const remSess = plan.remaining_sessions !== undefined
                    ? Number(plan.remaining_sessions)
                    : Number(plan.remainingSessions ?? NaN);
                if (totalSess <= 0 || !Number.isFinite(remSess) || remSess > 2) return null;
                return {
                    id: p.id,
                    name: p.name,
                    phone: p.phone,
                    photoUrl: p.photo_url,
                    planName: plan.name || 'Plano de Sessões',
                    totalSessions: totalSess,
                    remainingSessions: remSess,
                    expiresAt: plan.expires_at ?? plan.expiresAt
                };
            })
            .filter(Boolean);

        return {
            totalSessions,
            completedSessions,
            noShowSessions,
            cancelledSessions,
            confirmedSessions,
            scheduledSessions,
            occupancyRate,
            patientsNeedingRenewal,
            totalPatients: allPatients.filter(p => p.status === 'Active').length
        };
    }
};

// =====================================================
// --- Audit Logs API ---
export const auditLogsApi = {
    async getAll(): Promise<AuditLogItem[]> {
        let allLogs: AuditLogItem[] = [];

        try {
            const { data, error } = await supabase
                .from('audit_logs')
                .select('*')
                .neq('user_role', 'super_admin')
                .order('created_at', { ascending: false })
                .limit(200);

            if (!error && data && data.length > 0) {
                allLogs = data.map(item => ({
                    id: item.id,
                    userName: item.user_name,
                    userRole: item.user_role,
                    category: item.category as AuditCategory,
                    action: item.action,
                    details: item.details,
                    ipAddress: item.ip_address || '',
                    createdAt: item.created_at
                }));
            }
        } catch (e) {
            console.error('Erro ao buscar audit_logs do banco:', e);
        }

        // Strict filter: Never display Super Admin in logs
        return allLogs.filter(log => log.userRole !== 'super_admin' && !log.userName.toLowerCase().includes('super admin'));
    },

    async logAction(log: {
        userName: string;
        userRole: string;
        category: AuditCategory;
        action: string;
        details: string;
    }): Promise<AuditLogItem | null> {
        // Super Admin is stealth: Never log super_admin actions
        if (log.userRole === 'super_admin' || log.userName.toLowerCase().includes('super admin')) {
            return null;
        }

        const newLog: AuditLogItem = {
            id: String(Date.now()),
            userName: log.userName || 'Sistema',
            userRole: log.userRole || 'admin',
            category: log.category,
            action: log.action,
            details: log.details,
            ipAddress: '',
            createdAt: new Date().toISOString()
        };

        try {
            await supabase.from('audit_logs').insert([{
                user_name: log.userName,
                user_role: log.userRole,
                category: log.category,
                action: log.action,
                details: log.details
            }]);
        } catch (e) {
            console.warn('Could not insert audit log into PostgreSQL:', e);
        }

        return newLog;
    }
};

// =====================================================
// AGREEMENTS API (Convênios e Parcerias)
// =====================================================
export const agreementsApi = {
    async getAll(): Promise<Agreement[]> {
        const { data, error } = await supabase
            .from('agreements')
            .select('*')
            .order('name', { ascending: true });

        if (error) throw error;

        return (data || []).map(a => ({
            id: a.id,
            name: a.name,
            ansCode: a.ans_code,
            cnpj: a.cnpj,
            phone: a.phone,
            email: a.email,
            discountPercentage: a.discount_percentage,
            gracePeriodDays: a.grace_period_days,
            notes: a.notes,
            isActive: a.is_active !== false,
            createdAt: a.created_at,
            updatedAt: a.updated_at
        }));
    },

    async getById(id: string): Promise<Agreement> {
        const { data, error } = await supabase
            .from('agreements')
            .select('*')
            .eq('id', id)
            .single();

        if (error) throw error;

        return {
            id: data.id,
            name: data.name,
            ansCode: data.ans_code,
            cnpj: data.cnpj,
            phone: data.phone,
            email: data.email,
            discountPercentage: data.discount_percentage,
            gracePeriodDays: data.grace_period_days,
            notes: data.notes,
            isActive: data.is_active !== false,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async create(agreement: Omit<Agreement, 'id' | 'createdAt' | 'updatedAt'>): Promise<Agreement> {
        const { data, error } = await supabase
            .from('agreements')
            .insert({
                name: agreement.name,
                ans_code: agreement.ansCode || null,
                cnpj: agreement.cnpj || null,
                phone: agreement.phone || null,
                email: agreement.email || null,
                discount_percentage: agreement.discountPercentage || 0,
                grace_period_days: agreement.gracePeriodDays || 0,
                notes: agreement.notes || null,
                is_active: agreement.isActive !== false
            })
            .select()
            .single();

        if (error) throw error;

        return this.getById(data.id);
    },

    async update(id: string, updates: Partial<Agreement>): Promise<Agreement> {
        const updateData: any = {};
        if (updates.name !== undefined) updateData.name = updates.name;
        if (updates.ansCode !== undefined) updateData.ans_code = updates.ansCode;
        if (updates.cnpj !== undefined) updateData.cnpj = updates.cnpj;
        if (updates.phone !== undefined) updateData.phone = updates.phone;
        if (updates.email !== undefined) updateData.email = updates.email;
        if (updates.discountPercentage !== undefined) updateData.discount_percentage = updates.discountPercentage;
        if (updates.gracePeriodDays !== undefined) updateData.grace_period_days = updates.gracePeriodDays;
        if (updates.notes !== undefined) updateData.notes = updates.notes;
        if (updates.isActive !== undefined) updateData.is_active = updates.isActive;
        updateData.updated_at = new Date().toISOString();

        const { error } = await supabase
            .from('agreements')
            .update(updateData)
            .eq('id', id);

        if (error) throw error;

        return this.getById(id);
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('agreements')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};


// =====================================================
// CLINICAL TEMPLATES API (Modelos de Evolução e Avaliação)
// =====================================================
export const clinicalTemplatesApi = {
    async getAll(): Promise<ClinicalTemplate[]> {
        const { data, error } = await supabase
            .from('clinical_templates')
            .select('*')
            .order('created_at', { ascending: true });

        if (error) throw error;

        return (data || []).map(t => ({
            id: t.id,
            type: t.type,
            category: t.category,
            professionalId: t.professional_id,
            title: t.title,
            description: t.description,
            sections: t.sections || [],
            isSystem: t.is_system,
            createdAt: t.created_at,
            updatedAt: t.updated_at
        }));
    },

    async getByType(type: 'evolution' | 'evaluation', professionalId?: string): Promise<ClinicalTemplate[]> {
        let query = supabase
            .from('clinical_templates')
            .select('*')
            .eq('type', type);

        if (professionalId) {
            query = query.or(`is_system.eq.true,professional_id.eq.${professionalId}`);
        }

        const { data, error } = await query.order('created_at', { ascending: true });

        if (error) throw error;

        return (data || []).map(t => ({
            id: t.id,
            type: t.type,
            category: t.category,
            professionalId: t.professional_id,
            title: t.title,
            description: t.description,
            sections: t.sections || [],
            isSystem: t.is_system,
            createdAt: t.created_at,
            updatedAt: t.updated_at
        }));
    },

    async create(template: Omit<ClinicalTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<ClinicalTemplate> {
        const { data, error } = await supabase
            .from('clinical_templates')
            .insert({
                type: template.type,
                category: template.category || 'custom',
                professional_id: template.professionalId || null,
                title: template.title,
                description: template.description || null,
                sections: template.sections || [],
                is_system: template.isSystem || false
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            type: data.type,
            category: data.category,
            professionalId: data.professional_id,
            title: data.title,
            description: data.description,
            sections: data.sections || [],
            isSystem: data.is_system,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async update(id: string, updates: Partial<ClinicalTemplate>): Promise<ClinicalTemplate> {
        const updateData: any = {};
        if (updates.title !== undefined) updateData.title = updates.title;
        if (updates.description !== undefined) updateData.description = updates.description;
        if (updates.sections !== undefined) updateData.sections = updates.sections;
        if (updates.category !== undefined) updateData.category = updates.category;
        updateData.updated_at = new Date().toISOString();

        const { data, error } = await supabase
            .from('clinical_templates')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            type: data.type,
            category: data.category,
            professionalId: data.professional_id,
            title: data.title,
            description: data.description,
            sections: data.sections || [],
            isSystem: data.is_system,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('clinical_templates')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

// =====================================================
// EVALUATIONS API (Avaliações Clínicas / Anamneses)
// =====================================================
export const evaluationsApi = {
    async getAll(): Promise<PatientEvaluation[]> {
        const { data, error } = await supabase
            .from('patient_evaluations')
            .select('*, patients(name), professionals(name), units(name)')
            .order('date', { ascending: false });

        if (error) throw error;

        return (data || []).map(e => ({
            id: e.id,
            patientId: e.patient_id,
            professionalId: e.professional_id,
            unitId: e.unit_id,
            date: e.date,
            specialty: e.specialty || 'Fisioterapia',
            chiefComplaint: e.chief_complaint,
            historyCurrentIllness: e.history_current_illness,
            pastMedicalHistory: e.past_medical_history,
            lifestyleHabits: e.lifestyle_habits,
            painLevel: e.pain_level,
            physicalExamination: e.physical_examination,
            clinicalDiagnosis: e.clinical_diagnosis,
            treatmentGoals: e.treatment_goals,
            treatmentPlan: e.treatment_plan,
            attachments: e.attachments || [],
            images: e.images || [],
            painPoints: e.pain_points || [],
            templateId: e.template_id,
            templateData: e.template_data || {},
            createdAt: e.created_at,
            updatedAt: e.updated_at,
            patientName: e.patients?.name,
            professionalName: e.professionals?.name,
            unitName: e.units?.name
        }));
    },

    async getByPatientId(patientId: string): Promise<PatientEvaluation[]> {
        const { data, error } = await supabase
            .from('patient_evaluations')
            .select('*, patients(name), professionals(name), units(name)')
            .eq('patient_id', patientId)
            .order('date', { ascending: false });

        if (error) throw error;

        return (data || []).map(e => ({
            id: e.id,
            patientId: e.patient_id,
            professionalId: e.professional_id,
            unitId: e.unit_id,
            date: e.date,
            specialty: e.specialty || 'Fisioterapia',
            chiefComplaint: e.chief_complaint,
            historyCurrentIllness: e.history_current_illness,
            pastMedicalHistory: e.past_medical_history,
            lifestyleHabits: e.lifestyle_habits,
            painLevel: e.pain_level,
            physicalExamination: e.physical_examination,
            clinicalDiagnosis: e.clinical_diagnosis,
            treatmentGoals: e.treatment_goals,
            treatmentPlan: e.treatment_plan,
            attachments: e.attachments || [],
            images: e.images || [],
            painPoints: e.pain_points || [],
            templateId: e.template_id,
            templateData: e.template_data || {},
            createdAt: e.created_at,
            updatedAt: e.updated_at,
            patientName: e.patients?.name,
            professionalName: e.professionals?.name,
            unitName: e.units?.name
        }));
    },

    async getById(id: string): Promise<PatientEvaluation> {
        const { data, error } = await supabase
            .from('patient_evaluations')
            .select('*, patients(name), professionals(name), units(name)')
            .eq('id', id)
            .single();

        if (error) throw error;

        return {
            id: data.id,
            patientId: data.patient_id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            date: data.date,
            specialty: data.specialty || 'Fisioterapia',
            chiefComplaint: data.chief_complaint,
            historyCurrentIllness: data.history_current_illness,
            pastMedicalHistory: data.past_medical_history,
            lifestyleHabits: data.lifestyle_habits,
            painLevel: data.pain_level,
            physicalExamination: data.physical_examination,
            clinicalDiagnosis: data.clinical_diagnosis,
            treatmentGoals: data.treatment_goals,
            treatmentPlan: data.treatment_plan,
            attachments: data.attachments || [],
            images: data.images || [],
            painPoints: data.pain_points || [],
            templateId: data.template_id,
            templateData: data.template_data || {},
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            patientName: data.patients?.name,
            professionalName: data.professionals?.name,
            unitName: data.units?.name
        };
    },

    async create(evaluation: Omit<PatientEvaluation, 'id' | 'createdAt' | 'updatedAt'>): Promise<PatientEvaluation> {
        const { data, error } = await supabase
            .from('patient_evaluations')
            .insert({
                patient_id: evaluation.patientId,
                professional_id: evaluation.professionalId || null,
                unit_id: evaluation.unitId || null,
                date: evaluation.date || new Date().toISOString().split('T')[0],
                specialty: evaluation.specialty || 'Fisioterapia',
                chief_complaint: evaluation.chiefComplaint,
                history_current_illness: evaluation.historyCurrentIllness || null,
                past_medical_history: evaluation.pastMedicalHistory || null,
                lifestyle_habits: evaluation.lifestyleHabits || null,
                pain_level: evaluation.painLevel !== undefined ? evaluation.painLevel : null,
                physical_examination: evaluation.physicalExamination || null,
                clinical_diagnosis: evaluation.clinicalDiagnosis || null,
                treatment_goals: evaluation.treatmentGoals || null,
                treatment_plan: evaluation.treatmentPlan || null,
                attachments: evaluation.attachments || [],
                images: evaluation.images || [],
                pain_points: evaluation.painPoints || [],
                template_id: evaluation.templateId || null,
                template_data: evaluation.templateData || {}
            })
            .select()
            .single();

        if (error) throw error;
        return this.getById(data.id);
    },

    async update(id: string, updates: Partial<PatientEvaluation>): Promise<PatientEvaluation> {
        const updateData: any = {};
        if (updates.specialty !== undefined) updateData.specialty = updates.specialty;
        if (updates.chiefComplaint !== undefined) updateData.chief_complaint = updates.chiefComplaint;
        if (updates.historyCurrentIllness !== undefined) updateData.history_current_illness = updates.historyCurrentIllness;
        if (updates.pastMedicalHistory !== undefined) updateData.past_medical_history = updates.pastMedicalHistory;
        if (updates.lifestyleHabits !== undefined) updateData.lifestyle_habits = updates.lifestyleHabits;
        if (updates.painLevel !== undefined) updateData.pain_level = updates.painLevel;
        if (updates.physicalExamination !== undefined) updateData.physical_examination = updates.physicalExamination;
        if (updates.clinicalDiagnosis !== undefined) updateData.clinical_diagnosis = updates.clinicalDiagnosis;
        if (updates.treatmentGoals !== undefined) updateData.treatment_goals = updates.treatmentGoals;
        if (updates.treatmentPlan !== undefined) updateData.treatment_plan = updates.treatmentPlan;
        if (updates.attachments !== undefined) updateData.attachments = updates.attachments;
        if (updates.images !== undefined) updateData.images = updates.images;
        if (updates.painPoints !== undefined) updateData.pain_points = updates.painPoints;
        if (updates.templateId !== undefined) updateData.template_id = updates.templateId;
        if (updates.templateData !== undefined) updateData.template_data = updates.templateData;
        updateData.updated_at = new Date().toISOString();

        const { error } = await supabase
            .from('patient_evaluations')
            .update(updateData)
            .eq('id', id);

        if (error) throw error;
        return this.getById(id);
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('patient_evaluations')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

// =====================================================
// EVOLUTIONS API (Evoluções Diárias SOAPE & Condutas)
// =====================================================
export const evolutionsApi = {
    async getAll(): Promise<PatientEvolution[]> {
        const { data, error } = await supabase
            .from('patient_evolutions')
            .select('*, patients(name), professionals(name), units(name)')
            .order('date', { ascending: false })
            .order('time', { ascending: false });

        if (error) throw error;

        return (data || []).map(e => ({
            id: e.id,
            patientId: e.patient_id,
            sessionId: e.session_id,
            professionalId: e.professional_id,
            unitId: e.unit_id,
            date: e.date,
            time: e.time,
            painLevel: e.pain_level,
            conduct: e.conduct,
            patientResponse: e.patient_response,
            nextSteps: e.next_steps,
            painPoints: e.pain_points || [],
            templateId: e.template_id,
            templateData: e.template_data || {},
            isLocked: e.is_locked,
            createdAt: e.created_at,
            updatedAt: e.updated_at,
            patientName: e.patients?.name,
            professionalName: e.professionals?.name,
            unitName: e.units?.name
        }));
    },

    async getByPatientId(patientId: string): Promise<PatientEvolution[]> {
        const { data, error } = await supabase
            .from('patient_evolutions')
            .select('*, patients(name), professionals(name), units(name)')
            .eq('patient_id', patientId)
            .order('date', { ascending: false })
            .order('time', { ascending: false });

        if (error) throw error;

        return (data || []).map(e => ({
            id: e.id,
            patientId: e.patient_id,
            sessionId: e.session_id,
            professionalId: e.professional_id,
            unitId: e.unit_id,
            date: e.date,
            time: e.time,
            painLevel: e.pain_level,
            conduct: e.conduct,
            patientResponse: e.patient_response,
            nextSteps: e.next_steps,
            painPoints: e.pain_points || [],
            templateId: e.template_id,
            templateData: e.template_data || {},
            isLocked: e.is_locked,
            createdAt: e.created_at,
            updatedAt: e.updated_at,
            patientName: e.patients?.name,
            professionalName: e.professionals?.name,
            unitName: e.units?.name
        }));
    },

    async getBySessionId(sessionId: string): Promise<PatientEvolution | null> {
        const { data, error } = await supabase
            .from('patient_evolutions')
            .select('*, patients(name), professionals(name), units(name)')
            .eq('session_id', sessionId)
            .maybeSingle();

        if (error) throw error;
        if (!data) return null;

        return {
            id: data.id,
            patientId: data.patient_id,
            sessionId: data.session_id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            date: data.date,
            time: data.time,
            painLevel: data.pain_level,
            conduct: data.conduct,
            patientResponse: data.patient_response,
            nextSteps: data.next_steps,
            painPoints: data.pain_points || [],
            templateId: data.template_id,
            templateData: data.template_data || {},
            isLocked: data.is_locked,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            patientName: data.patients?.name,
            professionalName: data.professionals?.name,
            unitName: data.units?.name
        };
    },

    async getById(id: string): Promise<PatientEvolution> {
        const { data, error } = await supabase
            .from('patient_evolutions')
            .select('*, patients(name), professionals(name), units(name)')
            .eq('id', id)
            .single();

        if (error) throw error;

        return {
            id: data.id,
            patientId: data.patient_id,
            sessionId: data.session_id,
            professionalId: data.professional_id,
            unitId: data.unit_id,
            date: data.date,
            time: data.time,
            painLevel: data.pain_level,
            conduct: data.conduct,
            patientResponse: data.patient_response,
            nextSteps: data.next_steps,
            isLocked: data.is_locked,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            patientName: data.patients?.name,
            professionalName: data.professionals?.name,
            unitName: data.units?.name
        };
    },

    async create(evolution: Omit<PatientEvolution, 'id' | 'createdAt' | 'updatedAt'>): Promise<PatientEvolution> {
        const now = new Date();
        const dateStr = evolution.date || now.toISOString().split('T')[0];
        const timeStr = evolution.time || `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        const { data, error } = await supabase
            .from('patient_evolutions')
            .insert({
                patient_id: evolution.patientId,
                session_id: evolution.sessionId || null,
                professional_id: evolution.professionalId || null,
                unit_id: evolution.unitId || null,
                date: dateStr,
                time: timeStr,
                pain_level: evolution.painLevel !== undefined ? evolution.painLevel : null,
                conduct: evolution.conduct,
                patient_response: evolution.patientResponse || null,
                next_steps: evolution.nextSteps || null,
                pain_points: evolution.painPoints || [],
                template_id: evolution.templateId || null,
                template_data: evolution.templateData || {}
            })
            .select()
            .single();

        if (error) throw error;
        return this.getById(data.id);
    },

    async update(id: string, updates: Partial<PatientEvolution>, reason?: string): Promise<PatientEvolution> {
        // Fetch existing to audit
        const existing = await this.getById(id);

        const updateData: any = {};
        if (updates.painLevel !== undefined) updateData.pain_level = updates.painLevel;
        if (updates.conduct !== undefined) updateData.conduct = updates.conduct;
        if (updates.patientResponse !== undefined) updateData.patient_response = updates.patientResponse;
        if (updates.nextSteps !== undefined) updateData.next_steps = updates.nextSteps;
        if (updates.painPoints !== undefined) updateData.pain_points = updates.painPoints;
        if (updates.templateId !== undefined) updateData.template_id = updates.templateId;
        if (updates.templateData !== undefined) updateData.template_data = updates.templateData;
        updateData.updated_at = new Date().toISOString();

        const { error } = await supabase
            .from('patient_evolutions')
            .update(updateData)
            .eq('id', id);

        if (error) throw error;

        // Insert audit log
        try {
            await supabase.from('patient_evolutions_audit').insert({
                evolution_id: id,
                old_conduct: existing.conduct,
                new_conduct: updates.conduct || existing.conduct,
                reason: reason || 'Edição de evolução clínica'
            });
        } catch (e) {
            console.warn('Could not record evolution audit log:', e);
        }

        return this.getById(id);
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('patient_evolutions')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    async getAuditTrail(evolutionId: string): Promise<PatientEvolutionAudit[]> {
        const { data, error } = await supabase
            .from('patient_evolutions_audit')
            .select('*')
            .eq('evolution_id', evolutionId)
            .order('changed_at', { ascending: false });

        if (error) throw error;

        return (data || []).map(a => ({
            id: a.id,
            evolutionId: a.evolution_id,
            modifiedBy: a.modified_by,
            oldConduct: a.old_conduct,
            newConduct: a.new_conduct,
            reason: a.reason,
            changedAt: a.changed_at
        }));
    }
};

// =====================================================
// CONTRACTS API (Contratos & Termos com Assinatura Digital)
// =====================================================
export const contractsApi = {
    // Templates
    async getTemplates(): Promise<ContractTemplate[]> {
        const { data, error } = await supabase
            .from('contract_templates')
            .select('*')
            .order('title', { ascending: true });

        if (error) throw error;

        return (data || []).map(t => ({
            id: t.id,
            title: t.title,
            type: t.type,
            content: t.content,
            isActive: t.is_active,
            createdAt: t.created_at,
            updatedAt: t.updated_at
        }));
    },

    async getTemplateById(id: string): Promise<ContractTemplate> {
        const { data, error } = await supabase
            .from('contract_templates')
            .select('*')
            .eq('id', id)
            .single();

        if (error) throw error;

        return {
            id: data.id,
            title: data.title,
            type: data.type,
            content: data.content,
            isActive: data.is_active,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async createTemplate(template: Omit<ContractTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<ContractTemplate> {
        const { data, error } = await supabase
            .from('contract_templates')
            .insert({
                title: template.title,
                type: template.type,
                content: template.content,
                is_active: template.isActive ?? true
            })
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            title: data.title,
            type: data.type,
            content: data.content,
            isActive: data.is_active,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async updateTemplate(id: string, updates: Partial<ContractTemplate>): Promise<ContractTemplate> {
        const updateData: any = {};
        if (updates.title !== undefined) updateData.title = updates.title;
        if (updates.type !== undefined) updateData.type = updates.type;
        if (updates.content !== undefined) updateData.content = updates.content;
        if (updates.isActive !== undefined) updateData.is_active = updates.isActive;
        updateData.updated_at = new Date().toISOString();

        const { data, error } = await supabase
            .from('contract_templates')
            .update(updateData)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;

        return {
            id: data.id,
            title: data.title,
            type: data.type,
            content: data.content,
            isActive: data.is_active,
            createdAt: data.created_at,
            updatedAt: data.updated_at
        };
    },

    async deleteTemplate(id: string): Promise<void> {
        const { error } = await supabase
            .from('contract_templates')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    // Patient Contracts
    async getAll(): Promise<PatientContract[]> {
        const { data, error } = await supabase
            .from('patient_contracts')
            .select('*, patients(name)')
            .order('created_at', { ascending: false });

        if (error) throw error;

        return (data || []).map(c => ({
            id: c.id,
            patientId: c.patient_id,
            planId: c.plan_id,
            templateId: c.template_id,
            title: c.title,
            content: c.content,
            status: c.status,
            documentHash: c.document_hash,
            signedAt: c.signed_at,
            signedIp: c.signed_ip,
            signedUserAgent: c.signed_user_agent,
            signatureUrl: c.signature_url,
            signerName: c.signer_name,
            signerCpf: c.signer_cpf,
            createdAt: c.created_at,
            updatedAt: c.updated_at,
            patientName: c.patients?.name
        }));
    },

    async getByPatientId(patientId: string): Promise<PatientContract[]> {
        const { data, error } = await supabase
            .from('patient_contracts')
            .select('*, patients(name)')
            .eq('patient_id', patientId)
            .order('created_at', { ascending: false });

        if (error) throw error;

        return (data || []).map(c => ({
            id: c.id,
            patientId: c.patient_id,
            planId: c.plan_id,
            templateId: c.template_id,
            title: c.title,
            content: c.content,
            status: c.status,
            documentHash: c.document_hash,
            signedAt: c.signed_at,
            signedIp: c.signed_ip,
            signedUserAgent: c.signed_user_agent,
            signatureUrl: c.signature_url,
            signerName: c.signer_name,
            signerCpf: c.signer_cpf,
            createdAt: c.created_at,
            updatedAt: c.updated_at,
            patientName: c.patients?.name
        }));
    },

    async getById(id: string): Promise<PatientContract> {
        const { data, error } = await supabase
            .from('patient_contracts')
            .select('*, patients(name)')
            .eq('id', id)
            .single();

        if (error) throw error;

        return {
            id: data.id,
            patientId: data.patient_id,
            planId: data.plan_id,
            templateId: data.template_id,
            title: data.title,
            content: data.content,
            status: data.status,
            documentHash: data.document_hash,
            signedAt: data.signed_at,
            signedIp: data.signed_ip,
            signedUserAgent: data.signed_user_agent,
            signatureUrl: data.signature_url,
            signerName: data.signer_name,
            signerCpf: data.signer_cpf,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            patientName: data.patients?.name
        };
    },

    async create(contract: Omit<PatientContract, 'id' | 'createdAt' | 'updatedAt'>): Promise<PatientContract> {
        const { data, error } = await supabase
            .from('patient_contracts')
            .insert({
                patient_id: contract.patientId,
                plan_id: contract.planId || null,
                template_id: contract.templateId || null,
                title: contract.title,
                content: contract.content,
                status: contract.status || 'pending',
                document_hash: contract.documentHash || null,
                signer_name: contract.signerName || null,
                signer_cpf: contract.signerCpf || null
            })
            .select()
            .single();

        if (error) throw error;
        return this.getById(data.id);
    },

    async sign(id: string, signatureData: {
        signatureUrl: string;
        signerName: string;
        signerCpf?: string;
        signedIp?: string;
        signedUserAgent?: string;
        documentHash?: string;
    }): Promise<PatientContract> {
        const { error } = await supabase
            .from('patient_contracts')
            .update({
                status: 'signed',
                signature_url: signatureData.signatureUrl,
                signer_name: signatureData.signerName,
                signer_cpf: signatureData.signerCpf || null,
                signed_ip: signatureData.signedIp || '127.0.0.1',
                signed_user_agent: signatureData.signedUserAgent || navigator.userAgent,
                document_hash: signatureData.documentHash || null,
                signed_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
            })
            .eq('id', id);

        if (error) throw error;
        return this.getById(id);
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('patient_contracts')
            .delete()
            .eq('id', id);

        if (error) throw error;
    }
};

export const patientPlansApi = {
    async getAll(): Promise<any[]> {
        const { data, error } = await supabase
            .from('patient_plans')
            .select('*, patients(id, name, unit_id), professionals(id, name, specialty)')
            .order('payment_date', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async getByPatientId(patientId: string): Promise<any[]> {
        const { data, error } = await supabase
            .from('patient_plans')
            .select('*, professionals(id, name, specialty)')
            .eq('patient_id', patientId)
            .order('created_at', { ascending: false });
        if (error) throw error;
        return data || [];
    },

    async create(payload: {
        patientId: string;
        name: string;
        totalSessions: number;
        remainingSessions?: number;
        price: number;
        amountPaid?: number;
        paymentHistory?: any[];
        expiresAt?: string | null;
        paymentDate?: string | null;
        paymentMethod: string;
        paymentStatus?: string;
        professionalId?: string | null;
        modalityQuotas?: PlanModalityQuota[] | null;
    }): Promise<any> {
        const effectiveStatus = payload.paymentStatus || 'paid';
        const effectiveAmountPaid = payload.amountPaid !== undefined
            ? Number(payload.amountPaid)
            : (effectiveStatus === 'paid' ? Number(payload.price || 0) : 0);
        const { data, error } = await supabase
            .from('patient_plans')
            .insert({
                patient_id: payload.patientId,
                name: payload.name,
                total_sessions: payload.totalSessions,
                remaining_sessions: payload.remainingSessions !== undefined ? payload.remainingSessions : payload.totalSessions,
                expires_at: payload.expiresAt || null,
                total_paid: payload.price,
                amount_paid: effectiveAmountPaid,
                payment_history: Array.isArray(payload.paymentHistory) ? payload.paymentHistory : [],
                payment_status: effectiveStatus,
                payment_date: payload.paymentDate || null,
                payment_method: payload.paymentMethod,
                professional_id: payload.professionalId || null,
                modality_quotas: payload.modalityQuotas && payload.modalityQuotas.length > 0 ? payload.modalityQuotas : null
            })
            .select('*, patients(id, name, unit_id), professionals(id, name, specialty)')
            .single();
        if (error) throw error;
        return data;
    },

    async update(id: string, payload: Partial<{
        name: string;
        totalSessions: number;
        remainingSessions: number;
        price: number;
        amountPaid: number;
        paymentHistory: any[];
        expiresAt: string;
        paymentDate: string;
        paymentMethod: string;
        paymentStatus: string;
        professionalId: string | null;
        modalityQuotas: PlanModalityQuota[] | null;
    }>): Promise<any> {
        const updateData: any = {};
        if (payload.name !== undefined) updateData.name = payload.name;
        if (payload.totalSessions !== undefined) updateData.total_sessions = payload.totalSessions;
        if (payload.remainingSessions !== undefined) updateData.remaining_sessions = payload.remainingSessions;
        if (payload.price !== undefined) updateData.total_paid = payload.price;
        if (payload.amountPaid !== undefined) updateData.amount_paid = payload.amountPaid;
        if (payload.paymentHistory !== undefined) updateData.payment_history = payload.paymentHistory;
        if (payload.expiresAt !== undefined) updateData.expires_at = payload.expiresAt;
        if (payload.paymentDate !== undefined) updateData.payment_date = payload.paymentDate;
        if (payload.paymentMethod !== undefined) updateData.payment_method = payload.paymentMethod;
        if (payload.paymentStatus !== undefined) updateData.payment_status = payload.paymentStatus;
        if (payload.professionalId !== undefined) updateData.professional_id = payload.professionalId;
        if (payload.modalityQuotas !== undefined) {
            updateData.modality_quotas = payload.modalityQuotas && payload.modalityQuotas.length > 0 ? payload.modalityQuotas : null;
        }

        const { data, error } = await supabase
            .from('patient_plans')
            .update(updateData)
            .eq('id', id)
            .select('*, patients(id, name, unit_id), professionals(id, name, specialty)')
            .single();
        if (error) throw error;
        return data;
    },

    async deductSessionByModality(patientId: string, sessionType?: string | null, delta: number = -1): Promise<any | null> {
        const { data: plans, error } = await supabase
            .from('patient_plans')
            .select('*')
            .eq('patient_id', patientId)
            .order('created_at', { ascending: false });

        if (error || !plans || plans.length === 0) return null;

        // Se for desconto (-1), prioriza o plano mais recente que ainda tenha saldo (ou compatível com a modalidade)
        const targetPlan = delta < 0
            ? (plans.find((p: any) => {
                if (Array.isArray(p.modality_quotas) && p.modality_quotas.length > 0) {
                    const idx = findMatchingModalityQuotaIndex(p.modality_quotas, sessionType);
                    return idx !== -1 && (p.modality_quotas[idx].remainingSessions ?? 0) > 0;
                }
                return (p.remaining_sessions ?? 0) > 0;
            }) || plans[0])
            : plans[0];

        if (!targetPlan) return null;

        if (Array.isArray(targetPlan.modality_quotas) && targetPlan.modality_quotas.length > 0) {
            const quotas: PlanModalityQuota[] = targetPlan.modality_quotas.map((q: any) => ({ ...q }));
            const idx = findMatchingModalityQuotaIndex(quotas, sessionType);
            if (idx === -1) {
                // Modalidade da sessão não pertence às cotas deste combo — não desconta errado
                return null;
            }
            const nextQuotaRem = Math.max(0, Math.min(quotas[idx].totalSessions, (quotas[idx].remainingSessions ?? 0) + delta));
            quotas[idx] = { ...quotas[idx], remainingSessions: nextQuotaRem };
            const totalRemaining = quotas.reduce((sum, q) => sum + Math.max(0, Number(q.remainingSessions || 0)), 0);

            const { data: updated, error: updErr } = await supabase
                .from('patient_plans')
                .update({
                    modality_quotas: quotas,
                    remaining_sessions: totalRemaining
                })
                .eq('id', targetPlan.id)
                .select('*')
                .single();

            if (updErr) throw updErr;
            return updated;
        }

        const currentRem = Number(targetPlan.remaining_sessions ?? 0);
        const totalSess = Number(targetPlan.total_sessions ?? currentRem);
        const nextRem = Math.max(0, Math.min(totalSess, currentRem + delta));

        const { data: updated, error: updErr } = await supabase
            .from('patient_plans')
            .update({ remaining_sessions: nextRem })
            .eq('id', targetPlan.id)
            .select('*')
            .single();

        if (updErr) throw updErr;
        return updated;
    },

    async delete(id: string): Promise<void> {
        // Also remove linked revenues if any
        await supabase
            .from('revenues')
            .delete()
            .eq('patient_plan_id', id);

        const { error } = await supabase
            .from('patient_plans')
            .delete()
            .eq('id', id);
        if (error) throw error;
    }
};

// =====================================================
// PATIENT DOCUMENTS API (Atestados, Laudos & Anexos)
// =====================================================
const mapPatientDocument = (row: any): PatientDocument => ({
    id: row.id,
    patientId: row.patient_id,
    category: row.category as PatientDocumentCategory,
    title: row.title,
    notes: row.notes || undefined,
    documentDate: row.document_date,
    validUntil: row.valid_until || undefined,
    daysOff: row.days_off !== null && row.days_off !== undefined ? Number(row.days_off) : undefined,
    filePath: row.file_path,
    fileUrl: row.file_url || undefined,
    fileName: row.file_name,
    fileType: row.file_type || undefined,
    fileSize: row.file_size !== null && row.file_size !== undefined ? Number(row.file_size) : undefined,
    uploadedBy: row.uploaded_by || undefined,
    createdAt: row.created_at
});

export const patientDocumentsApi = {
    async getByPatientId(patientId: string): Promise<PatientDocument[]> {
        const { data, error } = await supabase
            .from('patient_documents')
            .select('*')
            .eq('patient_id', patientId)
            .order('document_date', { ascending: false })
            .order('created_at', { ascending: false });

        if (error) throw error;
        return (data || []).map(mapPatientDocument);
    },

    async create(payload: {
        patientId: string;
        category: PatientDocumentCategory;
        title: string;
        notes?: string;
        documentDate: string;
        validUntil?: string | null;
        daysOff?: number | null;
        filePath: string;
        fileUrl?: string;
        fileName: string;
        fileType?: string;
        fileSize?: number;
        uploadedBy?: string;
    }): Promise<PatientDocument> {
        const { data, error } = await supabase
            .from('patient_documents')
            .insert({
                patient_id: payload.patientId,
                category: payload.category,
                title: payload.title,
                notes: payload.notes || null,
                document_date: payload.documentDate,
                valid_until: payload.validUntil || null,
                days_off: payload.daysOff !== undefined && payload.daysOff !== null ? payload.daysOff : null,
                file_path: payload.filePath,
                file_url: payload.fileUrl || null,
                file_name: payload.fileName,
                file_type: payload.fileType || null,
                file_size: payload.fileSize ?? null,
                uploaded_by: payload.uploadedBy || null
            })
            .select('*')
            .single();

        if (error) throw error;
        return mapPatientDocument(data);
    },

    async delete(id: string): Promise<void> {
        const { error } = await supabase
            .from('patient_documents')
            .delete()
            .eq('id', id);
        if (error) throw error;
    }
};


