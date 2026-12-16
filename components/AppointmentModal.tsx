import React, { useState, useEffect, useMemo, useRef } from 'react';
import { UnitId, Session, SessionStatus, Professional, Patient, Unit, Agreement, Room, isClinicalProfessional, Specialty } from '../types';
import { patientsApi, professionalsApi, unitsApi, agreementsApi, sessionsApi, specialtiesApi, planTemplatesApi, patientPlansApi } from '../src/services/api';
import { revenuesApi, getPaymentFeePercentage } from '../src/services/financial-api';
import { roomsApi } from '../src/services/rooms-api';
import { QuickPatientModal } from './QuickPatientModal';
import { PlanTemplateCombobox } from './PlanTemplateCombobox';
import { ProcedureCombobox } from './ProcedureCombobox';
import { ProfessionalHoursModal } from './Calendar/ProfessionalHoursModal';
import { maskPhone, formatPhone } from '../src/utils/masks';
import { inferWeeklyFrequency, calculatePlanEndDate } from '../src/utils/planCalculations';
import { timeToMinutes } from '../src/utils/calendar-layout';
import { useNavigate } from 'react-router-dom';
import { X, Lock, Unlock, UserPlus, Plus, Search, CheckCircle2 } from 'lucide-react';
import { DAYS_OF_WEEK } from '../src/utils/repetition';
import { matchesPatientSearch, scorePatientMatch } from '../src/utils/search';
import toast from 'react-hot-toast';

interface PatientRepeatOverride {
  repeat: boolean;
  repeatDays: number[];
  repeatCountInput: string;
}

interface FinancialLaunchPayload {
  amount: number;
  paymentMethod: string;
  isPaid: boolean;
  paymentDate: string;
}

interface AppointmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (
    session: Session,
    options?: {
      keepOpen?: boolean;
      extraPatientIds?: string[];
      patientRepeatMap?: Record<string, { repeat: boolean; repeatDays: number[]; repeatCount: number }>;
      patientProcedureMap?: Record<string, string>;
      financialLaunch?: FinancialLaunchPayload;
    }
  ) => Promise<void> | void;
  onDelete?: (sessionId: string) => void;
  currentUnit: UnitId;
  editingSession?: Session | null;
  initialDate?: string;
  initialTime?: string;
  initialProfessionalId?: string;
  preloadedPatients?: Patient[];
  preloadedProfessionals?: Professional[];
  preloadedUnits?: Unit[];
  preloadedAgreements?: Agreement[];
  onPatientCreated?: (patient: Patient) => void;
}

const STATUS_CONFIG: Record<SessionStatus, { label: string; color: string }> = {
  [SessionStatus.SCHEDULED]: { label: 'Agendado', color: 'bg-blue-500' },
  [SessionStatus.CONFIRMED]: { label: 'Confirmado', color: 'bg-emerald-500' },
  [SessionStatus.COMPLETED]: { label: 'Realizado', color: 'bg-gray-400' },
  [SessionStatus.NOSHOW]: { label: 'Falta', color: 'bg-red-500' },
  [SessionStatus.CANCELED]: { label: 'Cancelado', color: 'bg-amber-500' }
};

export const AppointmentModal: React.FC<AppointmentModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  currentUnit,
  editingSession,
  initialDate,
  initialTime,
  initialProfessionalId,
  preloadedPatients,
  preloadedProfessionals,
  preloadedUnits,
  preloadedAgreements,
  onPatientCreated
}) => {
  const isEditMode = !!editingSession;
  const navigate = useNavigate();

  // Data Sources
  const [patients, setPatients] = useState<Patient[]>([]);
  const [professionals, setProfessionals] = useState<Professional[]>([]);
  const [allUnits, setAllUnits] = useState<Unit[]>([]);
  const [agreements, setAgreements] = useState<Agreement[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>(
    editingSession?.unitId || (currentUnit === 'ALL' ? '' : currentUnit)
  );
  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);
  const [isQuickPatientModalOpen, setIsQuickPatientModalOpen] = useState(false);
  const [isHoursModalOpen, setIsHoursModalOpen] = useState(false);

  // Form State
  const [date, setDate] = useState<string>(
    editingSession?.date || initialDate || new Date().toISOString().split('T')[0]
  );
  const [startTime, setStartTime] = useState<string>(editingSession?.time || initialTime || '08:00');
  const [endTime, setEndTime] = useState<string>(editingSession?.endTime || '09:00');

  // Repetição
  const [isRepeat, setIsRepeat] = useState<boolean>(
    editingSession?.repeatWeekly || editingSession?.repeat || false
  );
  const [repeatFrequency, setRepeatFrequency] = useState<'weekly' | 'daily' | 'biweekly' | 'monthly'>(
    editingSession?.repeatFrequency || 'weekly'
  );
  const [repeatCountInput, setRepeatCountInput] = useState<string>(
    String(editingSession?.repeatCount || 10)
  );
  const parsedRepeatCount = Math.min(100, Math.max(1, parseInt(repeatCountInput, 10) || 1));
  const [repeatDays, setRepeatDays] = useState<number[]>(() => {
    if (editingSession?.repeatDays && editingSession.repeatDays.length > 0) {
      return editingSession.repeatDays;
    }
    const dStr = editingSession?.date || initialDate || new Date().toISOString().split('T')[0];
    const [y, m, d] = dStr.split('-').map(Number);
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      return [new Date(y, m - 1, d, 12, 0, 0).getDay()];
    }
    return [new Date().getDay()];
  });

  const [isEncaixe, setIsEncaixe] = useState<boolean>(editingSession?.isEncaixe || false);

  const [selectedProfessionalId, setSelectedProfessionalId] = useState<string>(
    editingSession?.professionalId || initialProfessionalId || ''
  );
  const [selectedPatientIds, setSelectedPatientIds] = useState<string[]>(
    editingSession?.patientId ? [editingSession.patientId] : []
  );
  const selectedPatientId = selectedPatientIds[0] || '';
  const [isAddingMorePatients, setIsAddingMorePatients] = useState(false);
  const [customRepeatPerPatient, setCustomRepeatPerPatient] = useState(false);
  const [patientRepeatOverrides, setPatientRepeatOverrides] = useState<Record<string, PatientRepeatOverride>>({});
  const [patientProcedureOverrides, setPatientProcedureOverrides] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [savedInBatchCount, setSavedInBatchCount] = useState(0);
  const patientSearchInputRef = useRef<HTMLInputElement>(null);
  const [patientSearchTerm, setPatientSearchTerm] = useState('');
  const [patientDisplayLimit, setPatientDisplayLimit] = useState(50);
  const [isPatientDropdownOpen, setIsPatientDropdownOpen] = useState(false);
  const patientSearchContainerRef = useRef<HTMLDivElement>(null);
  const [agreementId, setAgreementId] = useState<string>(editingSession?.agreementId || '');
  const [authorizationCode, setAuthorizationCode] = useState<string>(editingSession?.authorizationCode || '');

  const [type, setType] = useState<string>(editingSession?.type || '');
  const [isOutsidePlan, setIsOutsidePlan] = useState<boolean>(editingSession?.isOutsidePlan || false);
  const [price, setPrice] = useState<string>(editingSession?.price?.toString() || '');
  const [finPaymentMethod, setFinPaymentMethod] = useState<string>('pix');
  const [finIsPaid, setFinIsPaid] = useState<boolean>(true);
  const [finPaymentDate, setFinPaymentDate] = useState<string>(
    editingSession?.date || initialDate || new Date().toISOString().split('T')[0]
  );

  // Vínculo rápido de pacote direto no modal de agendamento
  const [planTemplates, setPlanTemplates] = useState<any[]>([]);
  const [isLinkingNewPlan, setIsLinkingNewPlan] = useState<boolean>(false);
  const [newPlanName, setNewPlanName] = useState<string>('');
  const [newPlanTotal, setNewPlanTotal] = useState<number>(8);
  const [newPlanRemaining, setNewPlanRemaining] = useState<number>(8);
  const [newPlanPrice, setNewPlanPrice] = useState<string>('');
  const [newPlanMethod, setNewPlanMethod] = useState<string>('pix');
  const [newPlanIsPaid, setNewPlanIsPaid] = useState<boolean>(true);
  const [newPlanModalityQuotas, setNewPlanModalityQuotas] = useState<any[] | null>(null);
  const [newPlanPaymentDate, setNewPlanPaymentDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [isSavingNewPlan, setIsSavingNewPlan] = useState<boolean>(false);

  const [status, setStatus] = useState<SessionStatus>(editingSession?.status || SessionStatus.SCHEDULED);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(editingSession?.roomId || '');

  const [patientPhone, setPatientPhone] = useState<string>('');
  const [reminderSms, setReminderSms] = useState<string>(editingSession?.reminderSms || 'none');
  const [reminderWhatsapp, setReminderWhatsapp] = useState<string>(
    editingSession?.reminderWhatsapp || 'none'
  );
  const [notes, setNotes] = useState<string>(editingSession?.notes || '');
  const [isBlockingMode, setIsBlockingMode] = useState(false);

  // Cadastro Rápido Simplificado (Nome + Telefone opcional)
  const [isInlineCreatingPatient, setIsInlineCreatingPatient] = useState(false);
  const [quickPatientName, setQuickPatientName] = useState('');
  const [quickPatientPhone, setQuickPatientPhone] = useState('');
  const [isSavingQuickPatient, setIsSavingQuickPatient] = useState(false);

  // Especialidades e Cadastro Rápido de Procedimento
  const [specialties, setSpecialties] = useState<Specialty[]>([]);
  const [isInlineCreatingProcedure, setIsInlineCreatingProcedure] = useState(false);
  const [quickProcedureName, setQuickProcedureName] = useState('');
  const [isSavingQuickProcedure, setIsSavingQuickProcedure] = useState(false);

  const handleSaveQuickPatient = async () => {
    if (!quickPatientName.trim()) {
      toast.error('Informe o nome do paciente.');
      return;
    }

    try {
      setIsSavingQuickPatient(true);
      const newPatientData: Omit<Patient, 'id'> = {
        name: quickPatientName.trim(),
        phone: quickPatientPhone.trim(),
        unitId: selectedUnitId || (currentUnit === 'ALL' ? (allUnits[0]?.id || '') : currentUnit),
        status: 'Active'
      };

      const created = await patientsApi.create(newPatientData);
      setPatients((prev) => [...prev, created]);
      onPatientCreated?.(created);
      setSelectedPatientIds((prev) => (isEditMode ? [created.id] : Array.from(new Set([...prev, created.id]))));
      if (created.phone) {
        setPatientPhone(formatPhone(created.phone));
      }
      setPatientSearchTerm('');
      setIsPatientDropdownOpen(false);
      setIsAddingMorePatients(false);
      setIsInlineCreatingPatient(false);
      setQuickPatientName('');
      setQuickPatientPhone('');
      toast.success(`Paciente ${created.name} cadastrado!`);
    } catch (err: any) {
      console.error('Erro ao cadastrar paciente rápido:', err);
      toast.error('Erro ao cadastrar paciente.');
    } finally {
      setIsSavingQuickPatient(false);
    }
  };

  const handleSaveQuickProcedure = async () => {
    const trimmed = quickProcedureName.trim();
    if (!trimmed) {
      toast.error('Informe o nome do procedimento/especialidade.');
      return;
    }

    try {
      setIsSavingQuickProcedure(true);
      const created = await specialtiesApi.create(trimmed);
      setSpecialties((prev) => [...prev, created]);
      setType(created.name);
      setIsInlineCreatingProcedure(false);
      setQuickProcedureName('');
      toast.success(`Procedimento "${created.name}" cadastrado com sucesso!`);
    } catch (err: any) {
      console.error('Erro ao cadastrar procedimento rápido:', err);
      toast.error('Erro ao cadastrar procedimento.');
    } finally {
      setIsSavingQuickProcedure(false);
    }
  };

  // Carrega todas as especialidades/procedimentos cadastrados na clínica e nos serviços dos profissionais
  const procedureOptions = useMemo(() => {
    const fromSpecialties = specialties.map((s) => s.name.trim()).filter(Boolean);
    const fromUnit = (unit?.specialties || []).map((s) => s.trim()).filter(Boolean);
    const fromProfServices = professionals.flatMap((p) =>
      (p.services || []).map((svc) => (svc.serviceName || '').trim()).filter(Boolean)
    );
    const set = new Set([...fromSpecialties, ...fromUnit, ...fromProfServices]);

    // Se estiver editando um agendamento já existente cujo tipo não consta na lista, preserva para não corromper histórico
    if (editingSession?.type && editingSession.type.trim()) {
      set.add(editingSession.type.trim());
    }

    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [specialties, unit, professionals, editingSession?.type]);

  // Load Data (reutiliza dados pré-carregados da Agenda para abertura instantânea)
  useEffect(() => {
    if (!isOpen) return;

    async function loadData() {
      try {
        const hasPreloaded =
          preloadedPatients && preloadedPatients.length > 0 &&
          preloadedProfessionals && preloadedProfessionals.length > 0 &&
          preloadedUnits && preloadedUnits.length > 0;

        if (!hasPreloaded) {
          setLoading(true);
        }

        const [patientsData, professionalsData, unitsList, agreementsData, specialtiesData, templatesData] = await Promise.all([
          preloadedPatients && preloadedPatients.length > 0 ? Promise.resolve(preloadedPatients) : patientsApi.getLightList(),
          preloadedProfessionals && preloadedProfessionals.length > 0 ? Promise.resolve(preloadedProfessionals) : professionalsApi.getAll(),
          preloadedUnits && preloadedUnits.length > 0 ? Promise.resolve(preloadedUnits) : unitsApi.getAll(),
          preloadedAgreements && preloadedAgreements.length > 0 ? Promise.resolve(preloadedAgreements) : agreementsApi.getAll().catch(() => []),
          specialtiesApi.getAll().catch(() => []),
          planTemplatesApi.getAll().catch(() => [])
        ]);

        setPatients(patientsData);
        setAllUnits(unitsList);
        setAgreements(agreementsData);
        setSpecialties((specialtiesData || []).filter((s: Specialty) => s.active !== false));
        setPlanTemplates((templatesData || []).filter((t: any) => t.active !== false));

        const activeUnitId =
          editingSession?.unitId || (currentUnit === 'ALL' ? (unitsList[0]?.id || '') : currentUnit);
        setSelectedUnitId(activeUnitId);

        const activeUnitObj = unitsList.find((u) => u.id === activeUnitId) || unitsList[0] || null;
        setUnit(activeUnitObj);

        const availablePros = professionalsData.filter(
          (p) => (!activeUnitId || p.unitIds.includes(activeUnitId) || currentUnit === 'ALL') && isClinicalProfessional(p)
        );
        setProfessionals(availablePros);

        // Se editando: profissional da sessão; se filtrado (1 profissional): fixa automaticamente; senão: vazio
        if (editingSession?.professionalId) {
          setSelectedProfessionalId(editingSession.professionalId);
        } else if (initialProfessionalId && availablePros.some((p) => p.id === initialProfessionalId)) {
          setSelectedProfessionalId(initialProfessionalId);
        } else {
          setSelectedProfessionalId('');
        }

        // Carregar Salas
        if (activeUnitId) {
          const roomsData = await roomsApi.getAll(activeUnitId).catch(() => []);
          setRooms(roomsData);
          if (!selectedRoomId && roomsData.length > 0) {
            setSelectedRoomId(roomsData[0].id);
          }
        }
      } catch (error) {
        console.error('Error loading appointment data:', error);
        toast.error('Erro ao carregar dados do agendamento');
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [isOpen, currentUnit, editingSession, initialDate, initialTime, initialProfessionalId]);

  // Helper to add 1 hour
  const calculateEndTimeOneHour = (timeStr: string): string => {
    if (!timeStr) return '09:00';
    const [h, m] = timeStr.split(':').map(Number);
    if (isNaN(h) || isNaN(m)) return '09:00';
    const endH = (h + 1) % 24;
    return `${endH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  // Sincronizar dados ao abrir/editar
  useEffect(() => {
    if (editingSession) {
      setDate(editingSession.date);
      setStartTime(editingSession.time);
      setEndTime(editingSession.endTime || calculateEndTimeOneHour(editingSession.time));
      const hasRepeat = !!(editingSession.repeat || editingSession.repeatWeekly);
      setIsRepeat(hasRepeat);
      setRepeatFrequency(editingSession.repeatFrequency || 'weekly');
      setRepeatCountInput(String(editingSession.repeatCount || 10));
      if (editingSession.repeatDays && editingSession.repeatDays.length > 0) {
        setRepeatDays(editingSession.repeatDays);
      } else if (editingSession.date) {
        const [y, m, d] = editingSession.date.split('-').map(Number);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
          setRepeatDays([new Date(y, m - 1, d, 12, 0, 0).getDay()]);
        }
      }
      setIsEncaixe(editingSession.isEncaixe || false);
      setSelectedProfessionalId(editingSession.professionalId);
      setSelectedPatientIds(editingSession.patientId ? [editingSession.patientId] : []);
      setIsAddingMorePatients(false);
      setSavedInBatchCount(0);
      setAgreementId(editingSession.agreementId || '');
      setAuthorizationCode(editingSession.authorizationCode || '');
      setType(editingSession.type || '');
      setIsOutsidePlan(editingSession.isOutsidePlan || false);
      setPrice(editingSession.price?.toString() || '');
      setStatus(editingSession.status || SessionStatus.SCHEDULED);
      setSelectedRoomId(editingSession.roomId || '');
      setReminderSms(editingSession.reminderSms || 'none');
      setReminderWhatsapp(editingSession.reminderWhatsapp || 'none');
      setNotes(editingSession.notes || '');
      setIsBlockingMode(editingSession.type?.includes('Bloqueio') || false);
      setPatientSearchTerm('');
      setPatientDisplayLimit(50);
      setIsPatientDropdownOpen(false);
    } else {
      // Limpeza COMPLETA de estados para agendamentos novos, impedindo vazamento de dados do horário anterior
      setType('');
      const curDate = initialDate || new Date().toISOString().split('T')[0];
      const curStart = initialTime || '08:00';
      if (initialDate) setDate(initialDate);
      setStartTime(curStart);
      setEndTime(calculateEndTimeOneHour(curStart));
      setSelectedProfessionalId(initialProfessionalId || '');
      setSelectedPatientIds([]);
      setIsAddingMorePatients(false);
      setCustomRepeatPerPatient(false);
      setPatientRepeatOverrides({});
      setPatientProcedureOverrides({});
      setSavedInBatchCount(0);
      setRepeatCountInput('10');
      setPatientPhone('');
      setAgreementId('');
      setAuthorizationCode('');
      setIsOutsidePlan(false);
      setPrice('');
      setFinPaymentMethod('pix');
      setFinIsPaid(true);
      setFinPaymentDate(curDate);
      setIsLinkingNewPlan(false);
      setStatus(SessionStatus.SCHEDULED);
      setSelectedRoomId(rooms[0]?.id || '');
      setReminderSms('none');
      setReminderWhatsapp('none');
      setNotes('');
      setIsEncaixe(false);
      setIsBlockingMode(false);
      setIsRepeat(false);
      setPatientSearchTerm('');
      setPatientDisplayLimit(50);
      setIsPatientDropdownOpen(false);
      setIsInlineCreatingPatient(false);
      setQuickPatientName('');
      setQuickPatientPhone('');
      const [y, m, d] = curDate.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        setRepeatDays([new Date(y, m - 1, d, 12, 0, 0).getDay()]);
      }
    }
  }, [editingSession, initialDate, initialTime, initialProfessionalId, isOpen]);

  // Fechar dropdown de pesquisa de paciente ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        patientSearchContainerRef.current &&
        !patientSearchContainerRef.current.contains(event.target as Node)
      ) {
        setIsPatientDropdownOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // Objeto do paciente selecionado
  const selectedPatient = useMemo(() => {
    return patients.find((p) => p.id === selectedPatientId) || null;
  }, [patients, selectedPatientId]);

  // Lista higienizada e ordenada alfabeticamente (priorizando nomes com letras reais de A-Z)
  const cleanPatients = useMemo(() => {
    return patients
      .filter((p) => {
        const name = (p.name || '').trim();
        // Remove linhas puras de traço/separador de planilha importada
        return name.length > 0 && !/^[-_=\s\.\/]{3,}$/.test(name);
      })
      .sort((a, b) => {
        const aName = (a.name || '').trim();
        const bName = (b.name || '').trim();
        const aIsLetter = /^[A-Za-zÀ-ÿ]/.test(aName);
        const bIsLetter = /^[A-Za-zÀ-ÿ]/.test(bName);
        if (aIsLetter && !bIsLetter) return -1;
        if (!aIsLetter && bIsLetter) return 1;
        return aName.localeCompare(bName, 'pt-BR', { sensitivity: 'base' });
      });
  }, [patients]);

  // Lista de pacientes filtrados por nome/sobrenome (qualquer ordem, sem acento/caixa), CPF e telefone
  const filteredPatients = useMemo(() => {
    const rawTerm = patientSearchTerm.trim();
    if (!rawTerm) {
      return cleanPatients;
    }

    return cleanPatients
      .filter((p) => matchesPatientSearch(p, rawTerm))
      .sort((a, b) => {
        const diff = scorePatientMatch(a, rawTerm) - scorePatientMatch(b, rawTerm);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
      });
  }, [cleanPatients, patientSearchTerm]);

  // Pacientes atualmente renderizados (com paginação progressiva ao rolar)
  const displayedPatients = useMemo(() => {
    return filteredPatients.slice(0, patientDisplayLimit);
  }, [filteredPatients, patientDisplayLimit]);

  // Sincronizar telefone ao selecionar paciente
  useEffect(() => {
    if (selectedPatientId) {
      const p = patients.find((pat) => pat.id === selectedPatientId);
      if (p) {
        const contact = p.phone || p.landlinePhone || p.guardianPhone || '';
        if (contact) {
          setPatientPhone(formatPhone(contact));
        }
        if (p.agreementId && !agreementId) {
          setAgreementId(p.agreementId);
        }
      }
    }
  }, [selectedPatientId, patients]);

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    if (newDate) {
      const [y, m, d] = newDate.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        const dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
        setRepeatDays((prev) => {
          if (prev.length <= 1) {
            return [dow];
          }
          return prev;
        });
      }
    }
  };

  const handleToggleRepeat = (checked: boolean) => {
    setIsRepeat(checked);
    if (checked && repeatDays.length === 0 && date) {
      const [y, m, d] = date.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        const dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
        setRepeatDays([dow]);
      }
    }
  };

  const handleToggleDay = (dayId: number) => {
    setRepeatDays((prev) => {
      if (prev.includes(dayId)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== dayId);
      } else {
        return [...prev, dayId].sort((a, b) => a - b);
      }
    });
  };

  // Recalcular horário de término ao alterar início
  const handleStartTimeChange = (newStart: string) => {
    setStartTime(newStart);
    const [h, m] = newStart.split(':').map(Number);
    if (!isNaN(h) && !isNaN(m)) {
      const endH = (h + 1) % 24;
      const endStr = `${endH.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
      setEndTime(endStr);
    }
  };

  const handleToggleBlocking = () => {
    setIsBlockingMode((prev) => !prev);
    if (!isBlockingMode) {
      setType('Bloqueio de Horário');
      setNotes((prev) => (prev ? prev : 'Horário bloqueado na agenda'));
    }
  };

  const submitAppointment = async (keepOpen: boolean) => {
    if (isSubmitting) return;

    if (!date || !startTime) {
      toast.error('Preencha a data e o horário.');
      return;
    }

    if (!selectedProfessionalId) {
      toast.error('Selecione o profissional responsável.');
      return;
    }

    if (!isBlockingMode && selectedPatientIds.length === 0) {
      toast.error('Selecione ou cadastre ao menos um paciente.');
      setIsPatientDropdownOpen(true);
      return;
    }

    // Calcula a duração em minutos
    let durationMinutes = 60;
    if (startTime && endTime) {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      if (!isNaN(sh) && !isNaN(sm) && !isNaN(eh) && !isNaN(em)) {
        const diff = (eh * 60 + em) - (sh * 60 + sm);
        if (diff > 0) durationMinutes = diff;
      }
    }

    const finalRepeatCount = Math.min(100, Math.max(1, parseInt(repeatCountInput, 10) || 1));
    const extraPatientIds = isBlockingMode ? [] : selectedPatientIds.slice(1);

    let patientRepeatMap: Record<string, { repeat: boolean; repeatDays: number[]; repeatCount: number }> | undefined;
    if (!isBlockingMode && selectedPatientIds.length > 1 && customRepeatPerPatient) {
      patientRepeatMap = {};
      for (const pid of selectedPatientIds) {
        const ov = patientRepeatOverrides[pid];
        const ovRepeat = ov ? ov.repeat : isRepeat;
        const ovDays = ov && ov.repeatDays.length > 0 ? ov.repeatDays : repeatDays;
        const ovCount = Math.min(100, Math.max(1, parseInt(ov ? ov.repeatCountInput : repeatCountInput, 10) || 1));
        patientRepeatMap[pid] = {
          repeat: ovRepeat,
          repeatDays: ovDays,
          repeatCount: ovCount
        };
      }
    }

    let patientProcedureMap: Record<string, string> | undefined;
    if (!isBlockingMode && selectedPatientIds.length > 1) {
      const hasCustomProc = selectedPatientIds.some((pid) => patientProcedureOverrides[pid] !== undefined);
      if (hasCustomProc) {
        patientProcedureMap = {};
        for (const pid of selectedPatientIds) {
          patientProcedureMap[pid] =
            patientProcedureOverrides[pid] !== undefined ? patientProcedureOverrides[pid] : type.trim();
        }
      }
    }

    const sessionData: Session = {
      id: editingSession?.id || '',
      patientId: isBlockingMode ? (selectedPatientId || patients[0]?.id || '') : selectedPatientIds[0],
      professionalId: selectedProfessionalId,
      unitId: selectedUnitId || (currentUnit === 'ALL' ? (allUnits[0]?.id || '') : currentUnit),
      date,
      time: startTime,
      endTime,
      duration: durationMinutes,
      type: isBlockingMode ? 'Bloqueio de Horário' : type.trim(),
      status: isBlockingMode ? SessionStatus.SCHEDULED : status,
      notes: isBlockingMode ? (notes.trim() || 'Horário Bloqueado') : notes.trim(),
      isOutsidePlan,
      price: isOutsidePlan
        ? (price ? parseFloat(price) : (selectedProfessional?.hourlyRate || undefined))
        : undefined,
      agreementId: agreementId || undefined,
      roomId: selectedRoomId || undefined,
      authorizationCode: authorizationCode.trim() || undefined,
      isEncaixe,
      reminderSms,
      reminderWhatsapp,
      repeatWeekly: isRepeat && repeatFrequency === 'weekly',
      repeat: isRepeat,
      repeatFrequency: isRepeat ? repeatFrequency : undefined,
      repeatCount: isRepeat ? finalRepeatCount : undefined,
      repeatDays: isRepeat ? repeatDays : undefined
    };

    const financialLaunch: FinancialLaunchPayload | undefined =
      !isBlockingMode && isOutsidePlan && parseFloat(price) > 0
        ? {
            amount: parseFloat(price),
            paymentMethod: finPaymentMethod,
            isPaid: finIsPaid,
            paymentDate: finPaymentDate || date
          }
        : undefined;

    try {
      setIsSubmitting(true);
      await onSave(sessionData, { keepOpen, extraPatientIds, patientRepeatMap, patientProcedureMap, financialLaunch });

      if (keepOpen && !isEditMode) {
        const addedCount = isBlockingMode ? 1 : selectedPatientIds.length;
        setSavedInBatchCount((prev) => prev + addedCount);
        // Mantém Profissional, Unidade, Data, Horário, Procedimento, Convênio e Sala; limpa apenas Paciente/Telefone/Obs
        setSelectedPatientIds([]);
        setIsAddingMorePatients(false);
        setCustomRepeatPerPatient(false);
        setPatientRepeatOverrides({});
        setPatientProcedureOverrides({});
        setPatientPhone('');
        setNotes('');
        setPatientSearchTerm('');
        setIsPatientDropdownOpen(true);
        setTimeout(() => patientSearchInputRef.current?.focus(), 60);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitAppointment(false);
  };

  if (!isOpen) return null;

  const selectedProfessional = professionals.find((p) => p.id === selectedProfessionalId);

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4 animate-fade-in">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-xs transition-opacity" onClick={onClose} />

      {/* Modal Card */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl relative z-10 overflow-hidden flex flex-col max-h-[92vh] border border-gray-100">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-base font-bold text-gray-900">
              {isBlockingMode
                ? (isEditMode ? 'Editar Bloqueio de Horário' : 'Bloquear Horário na Agenda')
                : isEditMode
                ? 'Editar Agendamento'
                : 'Novo agendamento'}
            </h2>
            {savedInBatchCount > 0 && !isEditMode && (
              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-full text-[10px] font-bold inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                {savedInBatchCount} agendado{savedInBatchCount > 1 ? 's' : ''}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isEditMode && isBlockingMode && onDelete && editingSession ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingSession.id);
                  toast.success('Horário liberado com sucesso!');
                  onClose();
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>Liberar Horário</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleToggleBlocking}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  isBlockingMode
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isBlockingMode ? 'Desbloquear' : 'Bloquear horário'}</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1.5 rounded-xl hover:bg-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
          {/* Linha 1: Data, Horário e Repetir */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Data:*
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded text-xs font-semibold text-gray-800 outline-none focus:border-blue-500 cursor-pointer"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Horário:*
              </label>
              <div className="flex items-center gap-2">
                <div className="flex items-center flex-1 border border-gray-300 rounded bg-white overflow-hidden focus-within:border-blue-500">
                  <span className="px-2 py-2 text-xs text-gray-500 bg-gray-50 border-r border-gray-200 select-none">
                    das
                  </span>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className="w-full px-2 py-2 text-xs font-bold text-gray-800 outline-none bg-white cursor-pointer"
                  />
                </div>

                <div className="flex items-center flex-1 border border-gray-300 rounded bg-white overflow-hidden focus-within:border-blue-500">
                  <span className="px-2 py-2 text-xs text-gray-500 bg-gray-50 border-r border-gray-200 select-none">
                    às
                  </span>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-2 py-2 text-xs font-bold text-gray-800 outline-none bg-white cursor-pointer"
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-3 pb-2.5">
              <label className="inline-flex items-center gap-2 cursor-pointer text-gray-800 font-bold text-xs select-none">
                <input
                  type="checkbox"
                  checked={isRepeat}
                  onChange={(e) => handleToggleRepeat(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                />
                <span>Repetir</span>
              </label>
            </div>
          </div>

          {/* Linha 2: Encaixe */}
          <div className="pt-0.5">
            <label className="inline-flex items-center gap-2 cursor-pointer text-gray-700 font-medium select-none">
              <input
                type="checkbox"
                checked={isEncaixe}
                onChange={(e) => setIsEncaixe(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
              />
              <span>Realizar encaixe de horário para o atendimento</span>
              <span className="text-gray-400 font-bold cursor-help" title="Permite agendar mesmo com conflito de horário">?</span>
            </label>
          </div>

          {/* Repetição - Bloco Customizado */}
          {isRepeat && (
            <div className="bg-[#f4f9fd] border border-[#d6e8f6] rounded-md p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-800 mb-1">
                    Frequência:*
                  </label>
                  <select
                    value={repeatFrequency}
                    onChange={(e) => setRepeatFrequency(e.target.value as any)}
                    className="w-full bg-white border border-gray-300 rounded px-3 py-2 text-xs text-gray-800 outline-none focus:border-blue-500 cursor-pointer"
                  >
                    <option value="weekly">Semanalmente</option>
                    <option value="daily">Diariamente</option>
                    <option value="biweekly">Quinzenalmente</option>
                    <option value="monthly">Mensalmente</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-800 mb-1">
                    Repetir:*
                  </label>
                  <div className="flex rounded border border-gray-300 bg-white overflow-hidden focus-within:border-blue-500">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={repeatCountInput}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
                        setRepeatCountInput(digits);
                      }}
                      onBlur={() => {
                        const clamped = Math.min(100, Math.max(1, parseInt(repeatCountInput, 10) || 1));
                        setRepeatCountInput(String(clamped));
                      }}
                      placeholder="10"
                      className="w-full px-3 py-2 text-xs font-medium text-gray-800 outline-none"
                    />
                    <span className="bg-white border-l border-gray-200 px-3 py-2 text-xs text-gray-600 select-none flex items-center">
                      sessões
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    {[4, 8, 10, 12].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRepeatCountInput(String(preset))}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                          parsedRepeatCount === preset && repeatCountInput !== ''
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-600 border-gray-200 hover:bg-blue-50 hover:border-blue-300'
                        }`}
                      >
                        {preset}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {(repeatFrequency === 'weekly' || repeatFrequency === 'biweekly' || repeatFrequency === 'daily') && (
                <div>
                  <label className="block text-xs font-bold text-gray-800 mb-1.5">
                    Dias para repetir:*
                  </label>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    {DAYS_OF_WEEK.map((day) => (
                      <label
                        key={day.id}
                        className="inline-flex items-center gap-1.5 text-xs text-gray-700 cursor-pointer select-none"
                      >
                        <input
                          type="checkbox"
                          checked={repeatDays.includes(day.id)}
                          onChange={() => handleToggleDay(day.id)}
                          className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-gray-300 cursor-pointer"
                        />
                        <span>{day.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Linha 3: Profissional */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-gray-700">
                Profissional: *
              </label>
              {!isEditMode && initialProfessionalId && selectedProfessionalId === initialProfessionalId && (
                <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-full text-[10px] font-bold">
                  Fixado pelo filtro da agenda
                </span>
              )}
            </div>
            <select
              required
              value={selectedProfessionalId}
              onChange={(e) => {
                const pId = e.target.value;
                setSelectedProfessionalId(pId);
                const p = professionals.find((prof) => prof.id === pId);
                if (isOutsidePlan && p && p.hourlyRate && (!price || price === '0')) {
                  setPrice(p.hourlyRate.toString());
                }
              }}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="" disabled>Selecione o profissional...</option>
              {professionals.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.specialty})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setIsHoursModalOpen(true)}
              className="text-[10px] text-blue-600 mt-1 hover:underline cursor-pointer inline-block text-left"
            >
              Verifique o horário de trabalho e o horário de intervalo de cada profissional.
            </button>
          </div>

          {/* Linha 4: Paciente & Cadastro Rápido Simplificado */}
          {!isBlockingMode && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700">
                  Paciente: *
                </label>
                <button
                  type="button"
                  onClick={() => setIsInlineCreatingPatient((prev) => !prev)}
                  className="text-[11px] text-primary font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>{isInlineCreatingPatient ? 'Selecionar da Lista' : 'Cadastro Rápido (Nome + Tel)'}</span>
                </button>
              </div>

              {isInlineCreatingPatient ? (
                <div className="p-3 bg-blue-50/50 border border-blue-100 rounded-xl space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder="Nome completo do paciente *"
                      value={quickPatientName}
                      onChange={(e) => setQuickPatientName(e.target.value)}
                      className="sm:col-span-6 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary"
                      autoFocus
                    />
                    <input
                      type="text"
                      placeholder="Telefone / WhatsApp (opcional)"
                      value={quickPatientPhone}
                      onChange={(e) => setQuickPatientPhone(formatPhone(e.target.value))}
                      className="sm:col-span-4 px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-primary"
                    />
                    <button
                      type="button"
                      disabled={isSavingQuickPatient || !quickPatientName.trim()}
                      onClick={handleSaveQuickPatient}
                      className="sm:col-span-2 px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                    >
                      {isSavingQuickPatient ? 'Salvando...' : 'Cadastrar'}
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-500 italic">
                    Cadastro rápido: apenas o nome é obrigatório; informe o telefone se desejar. Os demais dados podem ser completados depois.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {/* Chips de múltiplos pacientes selecionados (modo novo agendamento com 2+ clientes) */}
                  {!isEditMode && selectedPatientIds.length > 1 && (
                    <div className="p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-blue-900">
                          {selectedPatientIds.length} clientes selecionados para este horário
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPatientIds([]);
                            setIsAddingMorePatients(false);
                            setIsPatientDropdownOpen(true);
                          }}
                          className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer"
                        >
                          Limpar todos
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        {selectedPatientIds.map((pid) => {
                          const p = patients.find((pat) => pat.id === pid);
                          if (!p) return null;
                          const customProc = patientProcedureOverrides[pid];
                          return (
                            <div
                              key={pid}
                              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg shadow-2xs"
                            >
                              <span className="text-xs font-bold text-blue-900 truncate max-w-[200px]">
                                {p.name}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <ProcedureCombobox
                                  compact
                                  className="w-[190px]"
                                  options={procedureOptions}
                                  value={customProc !== undefined ? customProc : '__DEFAULT__'}
                                  defaultOption={{
                                    value: '__DEFAULT__',
                                    label: `Padrão (${type || 'Sem proc.'})`
                                  }}
                                  emptyLabel="Sem procedimento"
                                  placeholder="Buscar proc..."
                                  onChange={(val) => {
                                    setPatientProcedureOverrides((prev) => {
                                      const next = { ...prev };
                                      if (val === '__DEFAULT__') {
                                        delete next[pid];
                                      } else {
                                        next[pid] = val;
                                      }
                                      return next;
                                    });
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPatientIds((prev) => prev.filter((id) => id !== pid));
                                    setPatientProcedureOverrides((prev) => {
                                      const next = { ...prev };
                                      delete next[pid];
                                      return next;
                                    });
                                  }}
                                  className="p-1 text-gray-400 hover:text-red-600 cursor-pointer"
                                  title="Remover cliente"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-2 mt-1 border-t border-blue-200/70 space-y-2">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-[11px] font-bold text-amber-800 select-none">
                          <input
                            type="checkbox"
                            checked={customRepeatPerPatient}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setCustomRepeatPerPatient(checked);
                              if (checked) {
                                setPatientRepeatOverrides((prev) => {
                                  const next = { ...prev };
                                  for (const pid of selectedPatientIds) {
                                    if (!next[pid]) {
                                      next[pid] = {
                                        repeat: isRepeat,
                                        repeatDays: [...repeatDays],
                                        repeatCountInput
                                      };
                                    }
                                  }
                                  return next;
                                });
                              }
                            }}
                            className="w-3.5 h-3.5 rounded text-amber-600 border-amber-300 cursor-pointer"
                          />
                          <span>Repetir individualmente por cliente (dias/sessões diferentes)</span>
                        </label>

                        {customRepeatPerPatient && (
                          <div className="space-y-1.5">
                            {selectedPatientIds.map((pid) => {
                              const p = patients.find((pat) => pat.id === pid);
                              if (!p) return null;
                              const ov = patientRepeatOverrides[pid] || {
                                repeat: isRepeat,
                                repeatDays: [...repeatDays],
                                repeatCountInput
                              };
                              const updateOv = (patch: Partial<PatientRepeatOverride>) => {
                                setPatientRepeatOverrides((prev) => ({
                                  ...prev,
                                  [pid]: { ...ov, ...patch }
                                }));
                              };
                              return (
                                <div
                                  key={pid}
                                  className="p-2 bg-white border border-blue-100 rounded-lg flex flex-wrap items-center justify-between gap-2"
                                >
                                  <div className="flex items-center gap-2 min-w-[120px]">
                                    <input
                                      type="checkbox"
                                      checked={ov.repeat}
                                      onChange={(e) => updateOv({ repeat: e.target.checked })}
                                      className="w-3.5 h-3.5 rounded text-blue-600 cursor-pointer"
                                      title="Repetir para este cliente"
                                    />
                                    <span className="text-[11px] font-bold text-gray-800 truncate max-w-[150px]">
                                      {p.name}
                                    </span>
                                  </div>

                                  {ov.repeat ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <div className="flex items-center gap-1">
                                        {DAYS_OF_WEEK.map((d) => {
                                          const active = ov.repeatDays.includes(d.id);
                                          return (
                                            <button
                                              key={d.id}
                                              type="button"
                                              onClick={() => {
                                                const nextDays = active
                                                  ? (ov.repeatDays.length > 1 ? ov.repeatDays.filter((x) => x !== d.id) : ov.repeatDays)
                                                  : [...ov.repeatDays, d.id].sort((a, b) => a - b);
                                                updateOv({ repeatDays: nextDays });
                                              }}
                                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border transition-colors cursor-pointer ${
                                                active
                                                  ? 'bg-blue-600 text-white border-blue-600'
                                                  : 'bg-gray-50 text-gray-500 border-gray-200 hover:bg-blue-50'
                                              }`}
                                            >
                                              {d.label.slice(0, 3)}
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <div className="flex items-center border border-gray-300 rounded bg-white overflow-hidden">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={ov.repeatCountInput}
                                          onChange={(e) => updateOv({ repeatCountInput: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                                          onBlur={() => {
                                            const clamped = Math.min(100, Math.max(1, parseInt(ov.repeatCountInput, 10) || 1));
                                            updateOv({ repeatCountInput: String(clamped) });
                                          }}
                                          className="w-10 px-1.5 py-0.5 text-[11px] font-bold text-center outline-none"
                                        />
                                        <span className="px-1.5 py-0.5 text-[10px] text-gray-500 bg-gray-50 border-l border-gray-200">
                                          x
                                        </span>
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[10px] text-gray-500 italic">
                                      Apenas na data inicial (sem repetição)
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Card único quando apenas 1 paciente selecionado */}
                  {selectedPatient && (isEditMode || selectedPatientIds.length === 1) && (
                    <div className="p-2.5 bg-blue-50/60 border border-blue-200 rounded-xl space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                            {selectedPatient.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs text-gray-900 truncate">
                                {selectedPatient.name}
                              </span>
                              {selectedPatient.cpf && (
                                <span className="text-[10px] text-gray-600 font-mono bg-white px-1.5 py-0.2 rounded border border-gray-200">
                                  CPF: {selectedPatient.cpf}
                                </span>
                              )}
                              {(selectedPatient.phone || selectedPatient.landlinePhone) && (
                                <span className="text-[10px] text-gray-600 font-mono">
                                  {formatPhone(selectedPatient.phone || selectedPatient.landlinePhone || '')}
                                </span>
                              )}
                            </div>
                            {selectedPatient.plan?.name && (
                              <p className="text-[10px] text-blue-700 font-medium truncate mt-0.5">
                                Plano: {selectedPatient.plan.name}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {!isEditMode && (
                            <button
                              type="button"
                              onClick={() => {
                                setIsAddingMorePatients(true);
                                setPatientSearchTerm('');
                                setIsPatientDropdownOpen(true);
                                setTimeout(() => patientSearchInputRef.current?.focus(), 40);
                              }}
                              className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                              title="Adicionar mais um cliente no mesmo horário"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Cliente</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPatientIds([]);
                              setIsAddingMorePatients(false);
                              setPatientSearchTerm('');
                              setIsPatientDropdownOpen(true);
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-red-50 text-gray-600 hover:text-red-600 border border-gray-200 hover:border-red-200 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1 cursor-pointer"
                            title="Trocar paciente selecionado"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Trocar</span>
                          </button>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          navigate(`/pacientes?patientId=${selectedPatient.id}&tab=timeline`);
                        }}
                        className="text-[11px] text-blue-600 font-bold hover:text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Ver Prontuário & Linha do Tempo de {selectedPatient.name} →</span>
                      </button>

                      {/* Bloco rápido de Pacote do Paciente (estilo ZenFisio) */}
                      {!isEditMode && (
                        <div className="pt-2 mt-1.5 border-t border-blue-200/70 space-y-2">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[11px] font-bold text-slate-700">
                              Pacote atual:{' '}
                              <span className="text-blue-700">
                                {selectedPatient.plan?.name
                                  ? `${selectedPatient.plan.name} (${selectedPatient.plan.remainingSessions || 0} de ${selectedPatient.plan.totalSessions || 0} restantes)`
                                  : 'Sem pacote ativo'}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setIsLinkingNewPlan((prev) => !prev);
                                setNewPlanPaymentDate(date || new Date().toISOString().split('T')[0]);
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              {isLinkingNewPlan ? 'Fechar pacote' : '+ Vincular novo pacote'}
                            </button>
                          </div>

                          {isLinkingNewPlan && (
                            <div className="p-3 bg-white border border-blue-200 rounded-xl space-y-2.5 shadow-2xs">
                              {planTemplates.length > 0 && (
                                <PlanTemplateCombobox
                                  templates={planTemplates}
                                  resetAfterSelect
                                  placeholder="Buscar pacote por nome ou valor (ex.: 190, pilates)..."
                                  onSelect={(_id, tmpl) => {
                                    if (!tmpl) return;
                                    setNewPlanName(tmpl.name);
                                    setNewPlanTotal(tmpl.sessions || 8);
                                    setNewPlanRemaining(tmpl.sessions || 8);
                                    setNewPlanPrice(String(tmpl.price || 0));
                                    setNewPlanModalityQuotas(
                                      Array.isArray(tmpl.modalityQuotas) && tmpl.modalityQuotas.length > 0
                                        ? tmpl.modalityQuotas.map(q => ({ ...q, remainingSessions: q.totalSessions }))
                                        : null
                                    );
                                  }}
                                />
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <input
                                  type="text"
                                  placeholder="Nome do pacote (ex: Pilates 8S)"
                                  value={newPlanName}
                                  onChange={(e) => setNewPlanName(e.target.value)}
                                  className="sm:col-span-5 px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none focus:border-blue-500"
                                />
                                <input
                                  type="number"
                                  min={1}
                                  placeholder="Total"
                                  title="Total de sessões"
                                  value={newPlanTotal}
                                  onChange={(e) => {
                                    const v = Math.max(1, Number(e.target.value) || 1);
                                    setNewPlanTotal(v);
                                    setNewPlanRemaining(v);
                                  }}
                                  className="sm:col-span-2 px-2 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none"
                                />
                                <input
                                  type="number"
                                  min={0}
                                  placeholder="Rest."
                                  title="Sessões restantes"
                                  value={newPlanRemaining}
                                  onChange={(e) => setNewPlanRemaining(Math.max(0, Number(e.target.value) || 0))}
                                  className="sm:col-span-2 px-2 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold text-blue-700 outline-none"
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  placeholder="Valor R$"
                                  value={newPlanPrice}
                                  onChange={(e) => setNewPlanPrice(e.target.value)}
                                  className="sm:col-span-3 px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-mono font-bold outline-none"
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                <select
                                  value={newPlanMethod}
                                  onChange={(e) => setNewPlanMethod(e.target.value)}
                                  className="sm:col-span-4 px-2 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none"
                                >
                                  <option value="pix">PIX (0%)</option>
                                  <option value="cartao_credito">Cartão Crédito (3,51%)</option>
                                  <option value="cartao_debito">Cartão Débito (1,45%)</option>
                                  <option value="dinheiro">Dinheiro (0%)</option>
                                  <option value="ted">Transferência / TED</option>
                                </select>
                                <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs font-bold text-gray-700 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={newPlanIsPaid}
                                    onChange={(e) => setNewPlanIsPaid(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded text-emerald-600"
                                  />
                                  <span>Pago?</span>
                                </label>
                                <input
                                  type="date"
                                  disabled={!newPlanIsPaid}
                                  value={newPlanPaymentDate}
                                  onChange={(e) => setNewPlanPaymentDate(e.target.value)}
                                  title="Data do pagamento (aceita data retroativa)"
                                  className="sm:col-span-4 px-2 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-semibold outline-none disabled:opacity-40"
                                />
                                <button
                                  type="button"
                                  disabled={isSavingNewPlan || !newPlanName.trim()}
                                  onClick={async () => {
                                    try {
                                      setIsSavingNewPlan(true);
                                      const refDate = date || new Date().toISOString().split('T')[0];
                                      const inferredFreq = inferWeeklyFrequency(newPlanName.trim(), newPlanTotal);
                                      const expiry = calculatePlanEndDate({
                                        referenceDate: refDate,
                                        totalSessions: newPlanTotal,
                                        remainingSessions: newPlanRemaining,
                                        weeklyFrequency: inferredFreq,
                                        planName: newPlanName.trim()
                                      }) || undefined;
                                      const valNum = parseFloat(newPlanPrice) || 0;
                                      const createdPlan = await patientPlansApi.create({
                                        patientId: selectedPatient.id,
                                        name: newPlanName.trim(),
                                        totalSessions: newPlanTotal,
                                        remainingSessions: newPlanRemaining,
                                        price: valNum,
                                        expiresAt: expiry,
                                        paymentDate: newPlanIsPaid ? newPlanPaymentDate : undefined,
                                        paymentMethod: newPlanMethod,
                                        paymentStatus: newPlanIsPaid ? 'paid' : 'pending',
                                        professionalId: selectedProfessionalId || null,
                                        modalityQuotas: newPlanModalityQuotas
                                      });
                                      await revenuesApi.syncPlanRevenue({
                                        planId: createdPlan.id,
                                        patientId: selectedPatient.id,
                                        unitId: selectedUnitId || selectedPatient.unitId,
                                        professionalId: selectedProfessionalId || null,
                                        amount: valNum,
                                        date: newPlanPaymentDate,
                                        description: `Pacote: ${newPlanName.trim()} - Paciente: ${selectedPatient.name}`,
                                        paymentMethod: newPlanMethod,
                                        isPaid: newPlanIsPaid
                                      });
                                      setPatients((prev) =>
                                        prev.map((pat) =>
                                          pat.id === selectedPatient.id
                                            ? {
                                                ...pat,
                                                plan: {
                                                  id: createdPlan.id,
                                                  name: newPlanName.trim(),
                                                  totalSessions: newPlanTotal,
                                                  remainingSessions: newPlanRemaining,
                                                  expiresAt: expiry,
                                                  totalPaid: valNum,
                                                  paymentStatus: newPlanIsPaid ? 'paid' : 'pending',
                                                  paymentDate: newPlanIsPaid ? newPlanPaymentDate : undefined,
                                                  paymentMethod: newPlanMethod,
                                                  modalityQuotas: newPlanModalityQuotas
                                                }
                                              }
                                            : pat
                                        )
                                      );
                                      setIsLinkingNewPlan(false);
                                      setNewPlanName('');
                                      setNewPlanPrice('');
                                      setNewPlanModalityQuotas(null);
                                      toast.success(`Pacote "${newPlanName.trim()}" vinculado a ${selectedPatient.name}!`);
                                    } catch (err) {
                                      console.error('Erro ao vincular pacote:', err);
                                      toast.error('Erro ao vincular pacote.');
                                    } finally {
                                      setIsSavingNewPlan(false);
                                    }
                                  }}
                                  className="sm:col-span-2 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  {isSavingNewPlan ? '...' : 'Salvar'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Campo de busca (visível quando nenhum selecionado, ou adicionando múltiplos no mesmo horário) */}
                  {(!selectedPatient || (!isEditMode && (isAddingMorePatients || selectedPatientIds.length > 1))) && (
                    <div className="relative" ref={patientSearchContainerRef}>
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 pointer-events-none" />
                        <input
                          ref={patientSearchInputRef}
                          type="text"
                          placeholder={
                            selectedPatientIds.length > 0
                              ? 'Adicionar outro cliente neste mesmo horário (nome, CPF ou celular)...'
                              : `Pesquise entre ${cleanPatients.length} pacientes por nome, CPF ou celular...`
                          }
                          value={patientSearchTerm}
                          onFocus={() => setIsPatientDropdownOpen(true)}
                          onChange={(e) => {
                            setPatientSearchTerm(e.target.value);
                            setPatientDisplayLimit(50);
                            setIsPatientDropdownOpen(true);
                          }}
                          className="w-full pl-9 pr-8 py-2 bg-gray-50 border border-gray-300 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary focus:bg-white transition-all placeholder:font-normal placeholder:text-gray-400"
                          autoComplete="off"
                        />
                        {patientSearchTerm && (
                          <button
                            type="button"
                            onClick={() => {
                              setPatientSearchTerm('');
                              setPatientDisplayLimit(50);
                              setIsPatientDropdownOpen(true);
                            }}
                            className="absolute right-2.5 p-1 text-gray-400 hover:text-gray-600 rounded-md cursor-pointer"
                            title="Limpar pesquisa"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {/* Dropdown com os pacientes filtrados */}
                      {isPatientDropdownOpen && (
                        <div
                          onScroll={(e) => {
                            const target = e.currentTarget;
                            if (target.scrollTop + target.clientHeight >= target.scrollHeight - 60) {
                              setPatientDisplayLimit((prev) => Math.min(prev + 50, filteredPatients.length));
                            }
                          }}
                          className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-xl shadow-lg z-50 divide-y divide-gray-100"
                        >
                          {displayedPatients.length > 0 ? (
                            <>
                              {displayedPatients.map((p) => {
                                const contactPhone = p.phone || p.landlinePhone || p.guardianPhone || '';
                                const alreadySelected = selectedPatientIds.includes(p.id);
                                return (
                                  <div
                                    key={p.id}
                                    onClick={() => {
                                      if (isEditMode) {
                                        setSelectedPatientIds([p.id]);
                                        setIsPatientDropdownOpen(false);
                                      } else {
                                        setSelectedPatientIds((prev) =>
                                          prev.includes(p.id) ? prev : [...prev, p.id]
                                        );
                                        if (!isAddingMorePatients && selectedPatientIds.length === 0) {
                                          setIsPatientDropdownOpen(false);
                                        }
                                      }
                                      setPatientSearchTerm('');
                                      if (contactPhone && selectedPatientIds.length === 0) {
                                        setPatientPhone(formatPhone(contactPhone));
                                      }
                                      if (p.agreementId && !agreementId) setAgreementId(p.agreementId);
                                    }}
                                    className={`p-2.5 hover:bg-blue-50/80 cursor-pointer transition-colors flex items-center justify-between gap-2 text-left ${
                                      alreadySelected ? 'bg-blue-50/50' : ''
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p className="font-bold text-xs text-gray-900 truncate">{p.name}</p>
                                      <div className="flex items-center gap-2 text-[10px] text-gray-500 mt-0.5 flex-wrap">
                                        {p.cpf ? (
                                          <span className="font-mono bg-gray-100 px-1.5 py-0.5 rounded text-gray-700">
                                            CPF: {p.cpf}
                                          </span>
                                        ) : (
                                          <span className="text-gray-400 italic">Sem CPF</span>
                                        )}
                                        {contactPhone ? (
                                          <span className="font-mono bg-blue-50/80 text-blue-800 px-1.5 py-0.5 rounded">
                                            Tel: {formatPhone(contactPhone)}
                                          </span>
                                        ) : (
                                          <span className="text-gray-400 italic">Sem telefone</span>
                                        )}
                                        {p.plan?.name && (
                                          <span className="text-blue-600 font-medium truncate">• {p.plan.name}</span>
                                        )}
                                      </div>
                                    </div>
                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                                      alreadySelected
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : 'text-blue-600 bg-blue-50'
                                    }`}>
                                      {alreadySelected ? 'Adicionado' : (selectedPatientIds.length > 0 && !isEditMode ? '+ Adicionar' : 'Selecionar')}
                                    </span>
                                  </div>
                                );
                              })}

                              {filteredPatients.length > displayedPatients.length ? (
                                <div className="p-2 text-center text-[10px] text-gray-500 bg-gray-50 border-t border-gray-100 font-medium">
                                  Mostrando {displayedPatients.length} de {filteredPatients.length} pacientes • Role para ver mais
                                </div>
                              ) : (
                                <div className="p-1.5 text-center text-[10px] text-gray-400 bg-gray-50/50 border-t border-gray-100">
                                  Total de {filteredPatients.length} pacientes listados
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="p-3 text-center">
                              <p className="text-xs text-gray-500 mb-2">
                                Nenhum paciente encontrado para "{patientSearchTerm}".
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickPatientName(patientSearchTerm.trim());
                                  setQuickPatientPhone('');
                                  setIsInlineCreatingPatient(true);
                                  setIsPatientDropdownOpen(false);
                                }}
                                className="px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors inline-flex items-center gap-1 cursor-pointer"
                              >
                                <UserPlus className="w-3 h-3" />
                                <span>Cadastrar "{patientSearchTerm.trim() || 'novo'}" agora</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Linha 5: Convênio & Senha/Autorização */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Convênio: *
              </label>
              <select
                value={agreementId}
                onChange={(e) => setAgreementId(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="">Particular</option>
                {agreements.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Senha/Autorização/Autenticador:
              </label>
              <input
                type="text"
                placeholder="Ex: AUT-984321"
                value={authorizationCode}
                onChange={(e) => setAuthorizationCode(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {/* Linha 6: Procedimento & Lançar no financeiro */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-bold text-gray-700">
                  Procedimento:
                </label>
                <button
                  type="button"
                  onClick={() => setIsInlineCreatingProcedure((prev) => !prev)}
                  className="text-[11px] text-primary font-bold hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isInlineCreatingProcedure ? 'Selecionar da Lista' : 'Novo Procedimento'}</span>
                </button>
              </div>

              {isInlineCreatingProcedure ? (
                <div className="p-2.5 bg-blue-50/50 border border-blue-100 rounded-xl space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Nome do procedimento (ex: Fisioterapia Pélvica)..."
                      value={quickProcedureName}
                      onChange={(e) => setQuickProcedureName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveQuickProcedure();
                        }
                      }}
                      className="flex-1 px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary"
                      autoFocus
                    />
                    <button
                      type="button"
                      disabled={isSavingQuickProcedure || !quickProcedureName.trim()}
                      onClick={handleSaveQuickProcedure}
                      className="px-3 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs whitespace-nowrap"
                    >
                      {isSavingQuickProcedure ? 'Salvando...' : 'Cadastrar'}
                    </button>
                  </div>
                  <p className="text-[10px] text-gray-500 italic">
                    Cadastro rápido: adiciona à lista de especialidades da clínica e seleciona automaticamente.
                  </p>
                </div>
              ) : (
                <ProcedureCombobox
                  options={procedureOptions}
                  value={type}
                  onChange={setType}
                  emptyLabel="Sem procedimento definido"
                  placeholder="Buscar procedimento (ex.: pilates, natacao, fisio, raia)..."
                />
              )}
            </div>

            <div className="space-y-1 pb-1">
              <label className="inline-flex items-center gap-2 cursor-pointer text-gray-800 font-bold">
                <input
                  type="checkbox"
                  checked={isOutsidePlan}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setIsOutsidePlan(checked);
                    if (checked && !finPaymentDate) {
                      setFinPaymentDate(date || new Date().toISOString().split('T')[0]);
                    }
                  }}
                  className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <span>Lançar atendimento no financeiro</span>
              </label>
            </div>
          </div>

          {/* Bloco Financeiro Expandido (estilo ZenFisio) */}
          {isOutsidePlan && !isBlockingMode && (
            <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Valor (R$): *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 120.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-xl text-xs font-mono font-bold text-emerald-800 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">
                    Forma de pagamento:
                  </label>
                  <select
                    value={finPaymentMethod}
                    onChange={(e) => setFinPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="pix">PIX (0%)</option>
                    <option value="dinheiro">Dinheiro (0%)</option>
                    <option value="cartao_debito">Cartão de Débito (taxa 1,45%)</option>
                    <option value="cartao_credito">Cartão de Crédito (taxa 3,51%)</option>
                    <option value="ted">Transferência / TED (0%)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-800 select-none">
                    <input
                      type="checkbox"
                      checked={finIsPaid}
                      onChange={(e) => setFinIsPaid(e.target.checked)}
                      className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                    />
                    <span>Pago?</span>
                  </label>
                  <input
                    type="date"
                    disabled={!finIsPaid}
                    value={finPaymentDate}
                    onChange={(e) => setFinPaymentDate(e.target.value)}
                    title="Data real do pagamento (aceita data retroativa)"
                    className="flex-1 px-3 py-1.5 bg-white border border-emerald-200 rounded-xl text-xs font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-45 cursor-pointer"
                  />
                </div>

                <div className="text-[11px] text-emerald-900 font-medium">
                  {(() => {
                    const gross = parseFloat(price) || 0;
                    const fee = getPaymentFeePercentage(finPaymentMethod);
                    const net = gross * (1 - fee / 100);
                    return fee > 0 && gross > 0
                      ? `Taxa maquininha (${fee}%): líquido R$ ${net.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : (finIsPaid ? 'Será lançado como Recebido no Fluxo de Caixa.' : 'Será lançado como Pendente no Fluxo de Caixa.');
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* Linha 7: Status & Sala Física */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Status:
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as SessionStatus)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                {Object.entries(STATUS_CONFIG).map(([key, val]) => (
                  <option key={key} value={key}>
                    {val.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Sala:
              </label>
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="">Não especificada</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (Capacidade: {r.capacity})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Linha 8: Celular & Lembretes */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Celular:
              </label>
              <input
                type="text"
                placeholder="(00) 00000-0000"
                value={patientPhone}
                onChange={(e) => setPatientPhone(formatPhone(e.target.value))}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-mono outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Lembrete SMS:
              </label>
              <select
                value={reminderSms}
                onChange={(e) => setReminderSms(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="none">Sem lembrete</option>
                <option value="1_day_before">1 dia antes</option>
                <option value="2_hours_before">2 horas antes</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">
                Lembrete WhatsApp:
              </label>
              <select
                value={reminderWhatsapp}
                onChange={(e) => setReminderWhatsapp(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                <option value="none">Sem lembrete</option>
                <option value="1_day_before">1 dia antes</option>
                <option value="2_hours_before">2 horas antes</option>
              </select>
            </div>
          </div>

          {/* Linha 9: Observações */}
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Observações:
            </label>
            <textarea
              rows={2}
              placeholder="Anotações do agendamento ou observações da recepção..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-gray-100 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('/settings?tab=schedule');
              }}
              className="text-xs text-primary font-bold hover:underline cursor-pointer"
            >
              Configurações da agenda
            </button>

            <div className="flex items-center gap-2">
              {isEditMode && onDelete && editingSession && (
                <button
                  type="button"
                  onClick={() => {
                    onDelete(editingSession.id);
                    toast.success(isBlockingMode ? 'Horário liberado com sucesso!' : 'Agendamento excluído com sucesso!');
                    onClose();
                  }}
                  className={`px-3 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                    isBlockingMode
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                      : 'text-red-600 hover:bg-red-50'
                  }`}
                >
                  {isBlockingMode ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>Liberar Horário (Desbloquear)</span>
                    </>
                  ) : (
                    <span>Excluir</span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl font-bold text-xs transition-colors cursor-pointer"
              >
                Fechar
              </button>

              {!isEditMode && (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => submitAppointment(true)}
                  className="px-4 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-xl font-bold text-xs transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  title="Salva e mantém Profissional, Data e Horário para agendar o próximo cliente"
                >
                  {isSubmitting ? 'Salvando...' : 'Salvar e Próximo'}
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl font-bold text-xs transition-all shadow-md shadow-primary/20 cursor-pointer active:scale-95 disabled:opacity-50"
              >
                {isSubmitting ? 'Salvando...' : isEditMode ? 'Salvar' : 'Salvar e Ir para Agenda'}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Quick Patient Modal */}
      {isQuickPatientModalOpen && (
        <QuickPatientModal
          isOpen={isQuickPatientModalOpen}
          onClose={() => setIsQuickPatientModalOpen(false)}
          onPatientCreated={(newPat) => {
            setPatients((prev) => [...prev, newPat]);
            onPatientCreated?.(newPat);
            setSelectedPatientIds((prev) => (isEditMode ? [newPat.id] : Array.from(new Set([...prev, newPat.id]))));
            setPatientPhone(formatPhone(newPat.phone));
            setPatientSearchTerm('');
            setIsPatientDropdownOpen(false);
            setIsAddingMorePatients(false);
            setIsQuickPatientModalOpen(false);
          }}
          currentUnit={selectedUnitId || currentUnit}
        />
      )}

      {/* Professional Working Hours Modal */}
      {isHoursModalOpen && (
        <ProfessionalHoursModal
          isOpen={isHoursModalOpen}
          onClose={() => setIsHoursModalOpen(false)}
          professionals={professionals}
          initialProfessionalId={selectedProfessionalId}
        />
      )}
    </div>
  );
};

export default AppointmentModal;
