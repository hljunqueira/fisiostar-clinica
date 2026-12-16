import React, { useState, useEffect } from 'react';
import { ScheduleViewConfig, DaySchedule, WeekDay, UserRole, Professional, Unit } from '../../types';
import { professionalsApi, unitsApi } from '../../src/services/api';
import { CalendarColorModal } from '../Calendar/CalendarColorModal';
import toast from 'react-hot-toast';
import { Clock, Calendar, Check, Save, Building2, CheckCircle2, XCircle } from 'lucide-react';

const STORAGE_KEY = 'fisiostar_schedule_view_config';

const WEEK_DAYS: { day: WeekDay; label: string }[] = [
  { day: 'monday', label: 'Segunda-feira' },
  { day: 'tuesday', label: 'Terça-feira' },
  { day: 'wednesday', label: 'Quarta-feira' },
  { day: 'thursday', label: 'Quinta-feira' },
  { day: 'friday', label: 'Sexta-feira' },
  { day: 'saturday', label: 'Sábado' },
  { day: 'sunday', label: 'Domingo' }
];

export const DEFAULT_SCHEDULE_CONFIG: ScheduleViewConfig = {
  defaultView: 'week',
  defaultDuration: 60,
  displayInterval: 60,
  defaultColor: 'emerald',
  repeatFrequency: 'biweekly',
  defaultRepeatCount: 10,
  showBirthdays: true,
  enableDragAndDrop: true,
  limitSlotByDuration: false,
  showProfessionalName: true
};

export const getSavedScheduleConfig = (): ScheduleViewConfig => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      delete parsed.days;
      return { ...DEFAULT_SCHEDULE_CONFIG, ...parsed };
    }
  } catch (_) {}
  return DEFAULT_SCHEDULE_CONFIG;
};

function normalizeUnitOperatingHours(existingHours?: DaySchedule[]): DaySchedule[] {
  return WEEK_DAYS.map(({ day }) => {
    const found = existingHours?.find((h) => h.day === day);
    if (found) {
      return {
        day,
        isOpen: Boolean(found.isOpen),
        start: found.start ? String(found.start).substring(0, 5) : '08:00',
        end: found.end ? String(found.end).substring(0, 5) : (day === 'saturday' ? '12:00' : '18:00')
      };
    }
    return {
      day,
      isOpen: day !== 'sunday',
      start: '08:00',
      end: day === 'saturday' ? '12:00' : '18:00'
    };
  });
}

interface ScheduleSettingsTabProps {
  currentRole?: UserRole;
}

const COLOR_PRESETS = [
  { id: 'emerald', label: 'Verde-mar', hex: '#059669', bg: 'bg-emerald-500' },
  { id: 'blue', label: 'Azul-oceano', hex: '#2563eb', bg: 'bg-blue-600' },
  { id: 'teal', label: 'Teal Clínico', hex: '#0d9488', bg: 'bg-teal-600' },
  { id: 'purple', label: 'Roxo Real', hex: '#7c3aed', bg: 'bg-purple-600' },
  { id: 'amber', label: 'Âmbar Solar', hex: '#d97706', bg: 'bg-amber-600' }
];

export const ScheduleSettingsTab: React.FC<ScheduleSettingsTabProps> = ({ currentRole = 'admin' }) => {
  const isAdmin = currentRole === 'admin' || currentRole === 'super_admin' || currentRole === 'superadmin';
  const [config, setConfig] = useState<ScheduleViewConfig>(getSavedScheduleConfig());
  const [saving, setSaving] = useState(false);
  const [isColorModalOpen, setIsColorModalOpen] = useState(false);
  const [professionals, setProfessionals] = useState<Professional[]>([]);

  // Estados para Unidades e Horários Reais do Banco
  const [units, setUnits] = useState<Unit[]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [unitHours, setUnitHours] = useState<DaySchedule[]>([]);
  const [loadingUnits, setLoadingUnits] = useState(true);

  useEffect(() => {
    professionalsApi.getAll().then(setProfessionals).catch(() => []);
    loadUnitsData();
  }, []);

  const loadUnitsData = async () => {
    try {
      setLoadingUnits(true);
      const data = await unitsApi.getAll();
      setUnits(data);
      if (data.length > 0) {
        setSelectedUnitId(data[0].id);
        setUnitHours(normalizeUnitOperatingHours(data[0].operatingHours));
      }
    } catch (error) {
      console.error('Erro ao carregar unidades:', error);
      toast.error('Erro ao carregar unidades do banco');
    } finally {
      setLoadingUnits(false);
    }
  };

  const handleSelectUnit = (unitId: string) => {
    setSelectedUnitId(unitId);
    const found = units.find((u) => u.id === unitId);
    if (found) {
      setUnitHours(normalizeUnitOperatingHours(found.operatingHours));
    }
  };

  const handleUpdateUnitHour = (dayKey: WeekDay, field: 'start' | 'end' | 'isOpen', value: any) => {
    setUnitHours((prev) =>
      prev.map((h) => (h.day === dayKey ? { ...h, [field]: value } : h))
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin) {
      toast.error('Somente administradores podem salvar as configurações globais da agenda.');
      return;
    }

    try {
      setSaving(true);

      // 1. Salvar preferências de visualização localmente
      const { ...cleanConfig } = config as any;
      delete cleanConfig.days;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleanConfig));

      // 2. Salvar horários da unidade diretamente no PostgreSQL via API
      if (selectedUnitId && unitHours.length > 0) {
        await unitsApi.update(selectedUnitId, { operatingHours: unitHours });
        // Sincronizar estado local das unidades
        setUnits((prev) =>
          prev.map((u) => (u.id === selectedUnitId ? { ...u, operatingHours: unitHours } : u))
        );
      }

      toast.success('Configurações da agenda e horários da unidade salvos com sucesso!');
    } catch (err) {
      console.error('Erro ao salvar horários:', err);
      toast.error('Erro ao salvar horários no banco de dados');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-base font-bold text-gray-900">
          Configurações de visualização de agenda
        </h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Defina as preferências visuais, intervalo da grade e os horários de expediente de cada unidade direto no banco de dados.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Bloco 1: Visualização, Duração e Intervalo */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Visualização padrão:*
            </label>
            <select
              value={config.defaultView}
              onChange={(e) => setConfig({ ...config, defaultView: e.target.value as any })}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="week">Semana</option>
              <option value="day">Dia</option>
              <option value="month">Mês</option>
              <option value="dayList">Lista do dia</option>
              <option value="weekList">Lista da semana</option>
            </select>
            <p className="text-[10px] text-gray-400 mt-1">
              Formato de visualização padrão da agenda
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Duração padrão:*
            </label>
            <div className="flex items-center">
              <input
                type="number"
                min="15"
                step="15"
                required
                value={config.defaultDuration}
                onChange={(e) => setConfig({ ...config, defaultDuration: parseInt(e.target.value) || 60 })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-l-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="px-3 py-2 bg-gray-100 border border-l-0 border-gray-200 rounded-r-xl text-xs text-gray-600 font-medium">
                minutos
              </span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              Duração padrão de um agendamento
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Intervalo de exibição:*
            </label>
            <div className="flex items-center">
              <input
                type="number"
                min="15"
                step="15"
                required
                value={config.displayInterval}
                onChange={(e) => setConfig({ ...config, displayInterval: parseInt(e.target.value) || 60 })}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-l-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary"
              />
              <span className="px-3 py-2 bg-gray-100 border border-l-0 border-gray-200 rounded-r-xl text-xs text-gray-600 font-medium">
                minutos
              </span>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              Intervalo entre um horário e outro na exibição da agenda
            </p>
          </div>
        </div>

        {/* Bloco 2: Cores e Repetições */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-gray-700">
                Cor dos agendamentos:
              </label>
              <button
                type="button"
                onClick={() => setIsColorModalOpen(true)}
                className="text-[10px] text-primary font-bold hover:underline cursor-pointer"
              >
                Personalizar cores
              </button>
            </div>
            <div className="relative flex items-center">
              <div
                className="absolute left-3 w-3.5 h-3.5 rounded-sm shrink-0 border border-black/10 z-10 pointer-events-none"
                style={{
                  backgroundColor: COLOR_PRESETS.find((c) => c.id === config.defaultColor)?.hex || '#059669'
                }}
              />
              <select
                value={config.defaultColor}
                onChange={(e) => setConfig({ ...config, defaultColor: e.target.value })}
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
              >
                {COLOR_PRESETS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[10px] text-gray-400 mt-1">
              Cor padrão utilizada para agendamentos na agenda
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Frequência de repetição padrão:
            </label>
            <select
              value={config.repeatFrequency}
              onChange={(e) => setConfig({ ...config, repeatFrequency: e.target.value as any })}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold outline-none focus:ring-2 focus:ring-primary cursor-pointer"
            >
              <option value="weekly">Semanal</option>
              <option value="biweekly">A cada 2 semanas</option>
              <option value="monthly">Mensal</option>
            </select>
            <p className="text-[10px] text-gray-400 mt-1">
              Frequência pré-selecionada em agendamentos recorrentes
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              Repetições padrão:*
            </label>
            <input
              type="number"
              min="1"
              max="52"
              required
              value={config.defaultRepeatCount}
              onChange={(e) => setConfig({ ...config, defaultRepeatCount: parseInt(e.target.value) || 10 })}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold outline-none focus:ring-2 focus:ring-primary"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              Número de sessões padrão criadas em repetições
            </p>
          </div>
        </div>

        {/* Bloco 3: Opções em Checkbox */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showBirthdays}
                onChange={(e) => setConfig({ ...config, showBirthdays: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <div>
                <span className="text-xs font-bold text-gray-800 block">Mostrar aniversariantes</span>
                <span className="text-[10px] text-gray-400 block">Exibe os aniversariantes na parte superior da agenda</span>
              </div>
            </label>

            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.showProfessionalName}
                onChange={(e) => setConfig({ ...config, showProfessionalName: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <div>
                <span className="text-xs font-bold text-gray-800 block">Mostrar nome do profissional</span>
                <span className="text-[10px] text-gray-400 block">Exibe o nome do profissional nos cards de atendimento</span>
              </div>
            </label>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableDragAndDrop}
                onChange={(e) => setConfig({ ...config, enableDragAndDrop: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <div>
                <span className="text-xs font-bold text-gray-800 block">Habilitar arrasta e solta na agenda</span>
                <span className="text-[10px] text-gray-400 block">Permite mover horários dos agendamentos diretamente na grade</span>
              </div>
            </label>
          </div>

          <div className="space-y-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={config.limitSlotByDuration}
                onChange={(e) => setConfig({ ...config, limitSlotByDuration: e.target.checked })}
                className="mt-0.5 w-4 h-4 rounded text-primary focus:ring-primary"
              />
              <div>
                <span className="text-xs font-bold text-gray-800 block">Delimitar horário de agendamentos</span>
                <span className="text-[10px] text-gray-400 block">Delimitar horário de início conforme a duração padrão</span>
              </div>
            </label>
          </div>
        </div>

        {/* Bloco 4: Horários da Unidade (Conectado diretamente ao Banco de Dados / unit_operating_hours) */}
        <div className="pt-6 border-t border-gray-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-primary" />
                <h3 className="text-xs font-bold text-gray-900 uppercase tracking-wider">
                  Horário de Funcionamento da Unidade (Banco de Dados)
                </h3>
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5">
                Os horários aqui configurados são gravados em tempo real na tabela de unidades do PostgreSQL e definem a escala de abertura e fechamento da agenda.
              </p>
            </div>

            {/* Seletor da Unidade Real */}
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-gray-700 whitespace-nowrap">
                Unidade:
              </label>
              <select
                value={selectedUnitId}
                onChange={(e) => handleSelectUnit(e.target.value)}
                disabled={loadingUnits || units.length === 0}
                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl text-xs font-bold text-gray-800 outline-none focus:ring-2 focus:ring-primary cursor-pointer disabled:opacity-50"
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} {u.city ? `(${u.city})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loadingUnits ? (
            <div className="p-8 text-center text-xs text-gray-400 bg-gray-50 rounded-xl border border-gray-200">
              Carregando horários da unidade...
            </div>
          ) : units.length === 0 ? (
            <div className="p-8 text-center text-xs text-gray-400 bg-gray-50 rounded-xl border border-gray-200">
              Nenhuma unidade cadastrada. Cadastre unidades na aba "Unidades".
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-200 rounded-xl bg-white shadow-xs">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50/80 border-b border-gray-200 text-gray-700">
                    <th className="p-3 font-bold w-40 border-r border-gray-200">Dia da Semana</th>
                    <th className="p-3 font-bold w-32 border-r border-gray-200">Status</th>
                    <th className="p-3 font-bold" colSpan={2}>Horário de Expediente</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {unitHours.map((d) => (
                    <tr
                      key={d.day}
                      className={`hover:bg-gray-50/60 transition-colors ${
                        !d.isOpen ? 'bg-gray-50/40 opacity-70' : ''
                      }`}
                    >
                      {/* Nome do Dia e Checkbox */}
                      <td className="p-3 border-r border-gray-200">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={d.isOpen}
                            onChange={(e) => handleUpdateUnitHour(d.day, 'isOpen', e.target.checked)}
                            className="w-4 h-4 rounded text-primary focus:ring-primary cursor-pointer"
                          />
                          <span className={`font-bold text-xs ${d.isOpen ? 'text-gray-900' : 'text-gray-400'}`}>
                            {WEEK_DAYS.find((wd) => wd.day === d.day)?.label || d.day}
                          </span>
                        </label>
                      </td>

                      {/* Badge Status */}
                      <td className="p-3 border-r border-gray-200">
                        {d.isOpen ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            Aberto
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200">
                            <XCircle className="w-3 h-3 text-gray-400" />
                            Fechado
                          </span>
                        )}
                      </td>

                      {/* Horário: das [start] às [end] */}
                      <td className="p-3" colSpan={2}>
                        <div className="flex items-center gap-2">
                          <span className="text-gray-400 text-[11px] font-medium">das</span>
                          <input
                            type="time"
                            disabled={!d.isOpen}
                            value={d.start}
                            onChange={(e) => handleUpdateUnitHour(d.day, 'start', e.target.value)}
                            className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-mono font-bold text-gray-800 outline-none focus:ring-2 focus:ring-primary disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                          <span className="text-gray-400 text-[11px] font-medium">às</span>
                          <input
                            type="time"
                            disabled={!d.isOpen}
                            value={d.end}
                            onChange={(e) => handleUpdateUnitHour(d.day, 'end', e.target.value)}
                            className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-mono font-bold text-gray-800 outline-none focus:ring-2 focus:ring-primary disabled:opacity-40 disabled:cursor-not-allowed"
                          />
                          {d.isOpen && (
                            <span className="text-[11px] text-gray-400 ml-2">
                              ({d.start} até {d.end})
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Botão de Salvar */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-primary/20 cursor-pointer flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Gravando no Banco de Dados...' : 'Salvar Configurações e Horários'}</span>
          </button>
        </div>
      </form>

      {/* Calendar Color Customizer Modal */}
      {isColorModalOpen && (
        <CalendarColorModal
          isOpen={isColorModalOpen}
          onClose={() => setIsColorModalOpen(false)}
          professionals={professionals}
          onSave={() => {}}
        />
      )}
    </div>
  );
};
