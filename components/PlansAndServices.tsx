import React, { useState, useEffect, useMemo } from 'react';
import {
    Tag, Plus, X, Edit3, Trash2, Save, CreditCard, Search, Building2,
    ChevronDown, ChevronRight, LayoutGrid, List, Copy, Layers, Sparkles,
    ChevronsDownUp, ChevronsUpDown
} from 'lucide-react';
import { PlanTemplate, PlanModalityQuota, Specialty, Unit, UnitId } from '../src/types';
import { planTemplatesApi, specialtiesApi, unitsApi, auditLogsApi } from '../src/services/api';
import { useAuth } from '../src/contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { ConfirmModal } from './ConfirmModal';

interface PlansAndServicesProps {
    currentUnit?: UnitId;
    units?: Unit[];
}

const getShortUnitLabel = (unitName?: string) => {
    if (!unitName) return 'Todas as Unidades';
    if (unitName.toLowerCase().includes('ararangu')) return 'Araranguá | Matriz';
    if (unitName.toLowerCase().includes('arroio')) return 'Arroio | Filial';
    return unitName;
};

const getSpecialtyStyle = (name: string) => {
    const n = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (n.includes('hidro') || n.includes('natacao') || n.includes('raia')) {
        return {
            badge: 'bg-sky-50 text-sky-700 border-sky-200',
            dot: 'bg-sky-500',
            headerBg: 'bg-sky-50/40 hover:bg-sky-50/70',
            border: 'border-sky-200/70'
        };
    }
    if (n.includes('pilates')) {
        return {
            badge: 'bg-violet-50 text-violet-700 border-violet-200',
            dot: 'bg-violet-500',
            headerBg: 'bg-violet-50/40 hover:bg-violet-50/70',
            border: 'border-violet-200/70'
        };
    }
    if (n.includes('fisio') || n.includes('traumato')) {
        return {
            badge: 'bg-blue-50 text-blue-700 border-blue-200',
            dot: 'bg-blue-500',
            headerBg: 'bg-blue-50/40 hover:bg-blue-50/70',
            border: 'border-blue-200/70'
        };
    }
    if (n.includes('lpf')) {
        return {
            badge: 'bg-rose-50 text-rose-700 border-rose-200',
            dot: 'bg-rose-500',
            headerBg: 'bg-rose-50/40 hover:bg-rose-50/70',
            border: 'border-rose-200/70'
        };
    }
    if (n.includes('quiro')) {
        return {
            badge: 'bg-amber-50 text-amber-700 border-amber-200',
            dot: 'bg-amber-500',
            headerBg: 'bg-amber-50/40 hover:bg-amber-50/70',
            border: 'border-amber-200/70'
        };
    }
    if (n.includes('liber') || n.includes('massag')) {
        return {
            badge: 'bg-teal-50 text-teal-700 border-teal-200',
            dot: 'bg-teal-500',
            headerBg: 'bg-teal-50/40 hover:bg-teal-50/70',
            border: 'border-teal-200/70'
        };
    }
    return {
        badge: 'bg-slate-100 text-slate-700 border-slate-200',
        dot: 'bg-slate-500',
        headerBg: 'bg-slate-50/60 hover:bg-slate-100/70',
        border: 'border-slate-200'
    };
};

const PlansAndServices: React.FC<PlansAndServicesProps> = ({ currentUnit = 'ALL', units: propUnits }) => {
    const { systemUser } = useAuth();
    const [plans, setPlans] = useState<PlanTemplate[]>([]);
    const [specialties, setSpecialties] = useState<Specialty[]>([]);
    const [units, setUnits] = useState<Unit[]>(propUnits || []);
    const [loading, setLoading] = useState(true);

    // Filtros & Visualização
    const [selectedUnitFilter, setSelectedUnitFilter] = useState<string>(currentUnit || 'ALL');
    const [selectedSpecialtyFilter, setSelectedSpecialtyFilter] = useState<string>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

    // Modais
    const [isSpecialtiesModalOpen, setIsSpecialtiesModalOpen] = useState(false);
    const [newSpecialtyName, setNewSpecialtyName] = useState('');
    const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
    const [editingPlan, setEditingPlan] = useState<Partial<PlanTemplate>>({});
    const [savingPlan, setSavingPlan] = useState(false);

    const [confirmModal, setConfirmModal] = useState<{
        isOpen: boolean;
        title: string;
        description: string;
        onConfirm: () => void;
    }>({
        isOpen: false,
        title: '',
        description: '',
        onConfirm: () => { }
    });

    const closeConfirmModal = () => setConfirmModal(prev => ({ ...prev, isOpen: false }));

    useEffect(() => {
        if (currentUnit) {
            setSelectedUnitFilter(currentUnit);
        }
    }, [currentUnit]);

    useEffect(() => {
        if (propUnits && propUnits.length > 0) {
            setUnits(propUnits);
        }
    }, [propUnits]);

    useEffect(() => {
        loadData();
    }, []);

    async function loadData() {
        try {
            setLoading(true);
            const [plansData, specsData, unitsData] = await Promise.all([
                planTemplatesApi.getAll(),
                specialtiesApi.getAll(),
                propUnits && propUnits.length > 0 ? Promise.resolve(propUnits) : unitsApi.getAll()
            ]);
            setPlans(plansData);
            setSpecialties(specsData);
            setUnits(unitsData);
        } catch (error) {
            console.error('Error loading plans and specialties:', error);
            toast.error('Erro ao carregar serviços e planos');
        } finally {
            setLoading(false);
        }
    }

    const unitNameById = useMemo(() => {
        const map = new Map<string, string>();
        units.forEach(u => map.set(u.id, getShortUnitLabel(u.name)));
        return map;
    }, [units]);

    const specialtyNameById = useMemo(() => {
        const map = new Map<string, string>();
        specialties.forEach(s => map.set(s.id, s.name));
        return map;
    }, [specialties]);

    // Planos filtrados por unidade (para contagens de especialidades)
    const plansByUnit = useMemo(() => {
        if (selectedUnitFilter === 'ALL') return plans;
        return plans.filter(p => !p.unitId || p.unitId === selectedUnitFilter);
    }, [plans, selectedUnitFilter]);

    // Contagem por unidade para os botões do segmented control
    const unitCounts = useMemo(() => {
        const counts: Record<string, number> = { ALL: plans.length };
        units.forEach(u => {
            counts[u.id] = plans.filter(p => !p.unitId || p.unitId === u.id).length;
        });
        return counts;
    }, [plans, units]);

    // Planos filtrados por unidade + especialidade + busca
    const filteredPlans = useMemo(() => {
        const q = searchQuery.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        return plansByUnit.filter(p => {
            if (selectedSpecialtyFilter !== 'ALL') {
                const specId = p.specialtyId || '__NONE__';
                if (specId !== selectedSpecialtyFilter) return false;
            }
            if (q) {
                const specName = p.specialtyId ? (specialtyNameById.get(p.specialtyId) || '') : '';
                const unitLabel = p.unitId ? (unitNameById.get(p.unitId) || '') : 'todas as unidades';
                const comboText = Array.isArray(p.modalityQuotas) ? p.modalityQuotas.map(m => m.modality).join(' ') : '';
                const haystack = `${p.name} ${specName} ${unitLabel} ${p.description || ''} ${comboText}`
                    .normalize('NFD')
                    .replace(/[\u0300-\u036f]/g, '')
                    .toLowerCase();
                if (!haystack.includes(q)) return false;
            }
            return true;
        });
    }, [plansByUnit, selectedSpecialtyFilter, searchQuery, specialtyNameById, unitNameById]);

    // Chips de especialidade com contagem dentro da unidade ativa
    const specialtyChips = useMemo(() => {
        const counts = new Map<string, number>();
        plansByUnit.forEach(p => {
            const key = p.specialtyId || '__NONE__';
            counts.set(key, (counts.get(key) || 0) + 1);
        });
        const list = specialties
            .map(s => ({ id: s.id, name: s.name, count: counts.get(s.id) || 0 }))
            .filter(item => item.count > 0)
            .sort((a, b) => a.name.localeCompare(b.name));
        if ((counts.get('__NONE__') || 0) > 0) {
            list.push({ id: '__NONE__', name: 'Sem Especialidade', count: counts.get('__NONE__') || 0 });
        }
        return list;
    }, [plansByUnit, specialties]);

    // Agrupamento final por especialidade
    const groupedPlans = useMemo(() => {
        const map = new Map<string, { id: string; name: string; items: PlanTemplate[] }>();
        filteredPlans.forEach(p => {
            const specId = p.specialtyId || '__NONE__';
            const specName = p.specialtyId ? (specialtyNameById.get(p.specialtyId) || 'Sem Especialidade') : 'Sem Especialidade';
            if (!map.has(specId)) {
                map.set(specId, { id: specId, name: specName, items: [] });
            }
            map.get(specId)!.items.push(p);
        });
        return Array.from(map.values())
            .map(group => ({
                ...group,
                items: [...group.items].sort((a, b) => a.name.localeCompare(b.name)),
                minPrice: Math.min(...group.items.map(i => Number(i.price || 0))),
                maxPrice: Math.max(...group.items.map(i => Number(i.price || 0)))
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [filteredPlans, specialtyNameById]);

    const allCollapsed = groupedPlans.length > 0 && groupedPlans.every(g => collapsedGroups[g.id]);

    const toggleGroup = (groupId: string) => {
        setCollapsedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
    };

    const toggleAllGroups = () => {
        if (allCollapsed) {
            setCollapsedGroups({});
        } else {
            const next: Record<string, boolean> = {};
            groupedPlans.forEach(g => { next[g.id] = true; });
            setCollapsedGroups(next);
        }
    };

    const handleAddSpecialty = async () => {
        if (!newSpecialtyName.trim()) return;
        try {
            const newSpec = await specialtiesApi.create(newSpecialtyName.trim());
            setSpecialties(prev => [...prev, newSpec].sort((a, b) => a.name.localeCompare(b.name)));
            setNewSpecialtyName('');
            toast.success('Especialidade adicionada');

            await auditLogsApi.logAction({
                userName: systemUser?.name || 'Colaborador',
                userRole: systemUser?.role || 'secretary',
                category: 'plans',
                action: 'Especialidade Adicionada',
                details: `Cadastrou a especialidade ${newSpec.name}.`
            });
        } catch (error) {
            console.error('Error adding specialty:', error);
            toast.error('Erro ao adicionar especialidade');
        }
    };

    const handleDeleteSpecialty = (id: string) => {
        const spec = specialties.find(s => s.id === id);
        setConfirmModal({
            isOpen: true,
            title: 'Remover Especialidade',
            description: `Tem certeza que deseja remover "${spec?.name || 'esta especialidade'}"? Planos vinculados ficarão sem especialidade até serem reclassificados.`,
            onConfirm: async () => {
                try {
                    await specialtiesApi.delete(id);
                    setSpecialties(prev => prev.filter(s => s.id !== id));
                    toast.success('Especialidade removida');

                    await auditLogsApi.logAction({
                        userName: systemUser?.name || 'Colaborador',
                        userRole: systemUser?.role || 'secretary',
                        category: 'plans',
                        action: 'Especialidade Excluída',
                        details: `Excluiu a especialidade ${spec?.name || id}.`
                    });
                } catch (error) {
                    console.error('Error deleting specialty:', error);
                    toast.error('Erro ao remover especialidade');
                }
            }
        });
    };

    const handleOpenPlanModal = (plan?: PlanTemplate, preset?: { specialtyId?: string; unitId?: string | null; duplicateFrom?: PlanTemplate }) => {
        if (plan) {
            setEditingPlan({
                ...plan,
                unitId: plan.unitId || null,
                modalityQuotas: Array.isArray(plan.modalityQuotas) ? plan.modalityQuotas.map(q => ({ ...q })) : null
            });
        } else if (preset?.duplicateFrom) {
            const src = preset.duplicateFrom;
            setEditingPlan({
                name: `${src.name} (Cópia)`,
                specialtyId: src.specialtyId || '',
                unitId: selectedUnitFilter !== 'ALL' ? selectedUnitFilter : (src.unitId || null),
                sessions: src.sessions,
                price: src.price,
                description: src.description || '',
                active: true,
                autoRenew: src.autoRenew || 'none',
                alertDaysBefore: src.alertDaysBefore ?? 7,
                financialLaunchType: src.financialLaunchType || 'total',
                commissionType: src.commissionType || 'none',
                commissionValue: src.commissionValue || 0,
                modalityQuotas: Array.isArray(src.modalityQuotas) ? src.modalityQuotas.map(q => ({ ...q })) : null
            });
        } else {
            const defaultUnitId = preset?.unitId !== undefined
                ? preset.unitId
                : (selectedUnitFilter !== 'ALL' ? selectedUnitFilter : null);
            const defaultSpecId = preset?.specialtyId && preset.specialtyId !== '__NONE__'
                ? preset.specialtyId
                : (selectedSpecialtyFilter !== 'ALL' && selectedSpecialtyFilter !== '__NONE__'
                    ? selectedSpecialtyFilter
                    : (specialties[0]?.id || ''));
            setEditingPlan({
                name: '',
                sessions: 8,
                price: 0,
                description: '',
                active: true,
                specialtyId: defaultSpecId,
                unitId: defaultUnitId,
                modalityQuotas: null
            });
        }
        setIsPlanModalOpen(true);
    };

    const handleSavePlan = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingPlan(true);

        try {
            const isCombo = Array.isArray(editingPlan.modalityQuotas) && editingPlan.modalityQuotas.length > 0;
            const cleanedQuotas: PlanModalityQuota[] | null = isCombo
                ? editingPlan.modalityQuotas!
                    .filter(q => q.modality.trim() && Number(q.totalSessions) > 0)
                    .map(q => ({
                        modality: q.modality.trim(),
                        totalSessions: Math.max(1, Number(q.totalSessions)),
                        remainingSessions: Math.max(1, Number(q.totalSessions)),
                        ...(q.allocatedValue && Number(q.allocatedValue) > 0 ? { allocatedValue: Number(q.allocatedValue) } : {})
                    }))
                : null;
            const finalSessions = cleanedQuotas && cleanedQuotas.length > 0
                ? cleanedQuotas.reduce((sum, q) => sum + q.totalSessions, 0)
                : Number(editingPlan.sessions || 0);

            if (editingPlan.id) {
                const updated = await planTemplatesApi.update(editingPlan.id, {
                    ...editingPlan,
                    unitId: editingPlan.unitId || null,
                    sessions: finalSessions,
                    modalityQuotas: cleanedQuotas && cleanedQuotas.length > 0 ? cleanedQuotas : null
                });
                setPlans(prev => prev.map(p => p.id === updated.id ? updated : p));
                toast.success('Plano atualizado');

                await auditLogsApi.logAction({
                    userName: systemUser?.name || 'Colaborador',
                    userRole: systemUser?.role || 'secretary',
                    category: 'plans',
                    action: 'Plano Editado',
                    details: `Atualizou as configurações do plano ${updated.name}.`
                });
            } else {
                if (!editingPlan.name || !finalSessions || editingPlan.price === undefined) {
                    setSavingPlan(false);
                    return;
                }

                const payload = {
                    name: editingPlan.name,
                    specialtyId: editingPlan.specialtyId,
                    unitId: editingPlan.unitId || null,
                    sessions: finalSessions,
                    price: editingPlan.price,
                    description: editingPlan.description,
                    active: editingPlan.active ?? true,
                    autoRenew: editingPlan.autoRenew,
                    alertDaysBefore: editingPlan.alertDaysBefore,
                    financialLaunchType: editingPlan.financialLaunchType,
                    commissionType: editingPlan.commissionType,
                    commissionValue: editingPlan.commissionValue,
                    modalityQuotas: cleanedQuotas && cleanedQuotas.length > 0 ? cleanedQuotas : null
                };

                const newPlan = await planTemplatesApi.create(payload);
                setPlans(prev => [...prev, newPlan]);
                toast.success('Plano criado');

                await auditLogsApi.logAction({
                    userName: systemUser?.name || 'Colaborador',
                    userRole: systemUser?.role || 'secretary',
                    category: 'plans',
                    action: 'Novo Plano Criado',
                    details: `Cadastrou o plano ${newPlan.name} com ${newPlan.sessions} sessões por R$ ${newPlan.price.toFixed(2)}.`
                });
            }
            setIsPlanModalOpen(false);
        } catch (error) {
            console.error(error);
            toast.error('Erro ao salvar plano');
        } finally {
            setSavingPlan(false);
        }
    };

    const handleDeletePlan = (id: string) => {
        const plan = plans.find(p => p.id === id);
        setConfirmModal({
            isOpen: true,
            title: 'Remover Plano',
            description: `Tem certeza que deseja remover "${plan?.name || 'este plano'}"? Esta ação não pode ser desfeita.`,
            onConfirm: async () => {
                try {
                    await planTemplatesApi.delete(id);
                    setPlans(prev => prev.filter(p => p.id !== id));
                    toast.success('Plano removido');

                    await auditLogsApi.logAction({
                        userName: systemUser?.name || 'Colaborador',
                        userRole: systemUser?.role || 'secretary',
                        category: 'plans',
                        action: 'Plano Excluído',
                        details: `Excluiu o pacote de plano ${plan?.name || id}.`
                    });
                } catch (error) {
                    console.error('Error deleting plan:', error);
                    toast.error('Erro ao remover plano');
                }
            }
        });
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            </div>
        );
    }

    const modalUnitPricePreview =
        Number(editingPlan.sessions || 0) > 0 && Number(editingPlan.price || 0) > 0
            ? Number(editingPlan.price) / Number(editingPlan.sessions)
            : 0;

    return (
        <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-start sm:items-center gap-3.5">
                    <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl border border-emerald-100 shrink-0">
                        <CreditCard className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Serviços e Planos</h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Catálogo organizado por unidade e especialidade ({filteredPlans.length} {filteredPlans.length === 1 ? 'plano' : 'planos'} em {groupedPlans.length} {groupedPlans.length === 1 ? 'especialidade' : 'especialidades'}).
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setIsSpecialtiesModalOpen(true)}
                        className="px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer"
                    >
                        <Tag className="w-4 h-4 text-blue-600" />
                        Especialidades ({specialties.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => handleOpenPlanModal()}
                        className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                        <Plus className="w-4 h-4" /> Novo Plano
                    </button>
                </div>
            </div>

            {/* Control Bar: Unidade + Busca + Visualização + Chips de Especialidade */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 space-y-3.5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    {/* Segmented Control de Unidade */}
                    <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/70">
                        <button
                            type="button"
                            onClick={() => { setSelectedUnitFilter('ALL'); setSelectedSpecialtyFilter('ALL'); }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                selectedUnitFilter === 'ALL'
                                    ? 'bg-white text-slate-900 shadow-2xs'
                                    : 'text-slate-600 hover:text-slate-900'
                            }`}
                        >
                            <Building2 className="w-3.5 h-3.5 text-blue-600" />
                            <span>Todas as Unidades</span>
                            <span className="px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 text-[10px]">
                                {unitCounts.ALL ?? 0}
                            </span>
                        </button>
                        {units.map(u => {
                            const active = selectedUnitFilter === u.id;
                            return (
                                <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => { setSelectedUnitFilter(u.id); setSelectedSpecialtyFilter('ALL'); }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                        active
                                            ? 'bg-white text-slate-900 shadow-2xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <span>{getShortUnitLabel(u.name)}</span>
                                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                                        active ? 'bg-blue-50 text-blue-700' : 'bg-slate-200/70 text-slate-600'
                                    }`}>
                                        {unitCounts[u.id] ?? 0}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Busca + Toggle View + Expand/Collapse */}
                    <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar plano, modalidade ou valor..."
                                className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:bg-white focus:ring-2 focus:ring-blue-500 transition-all"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                    aria-label="Limpar busca"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200/70">
                            <button
                                type="button"
                                onClick={() => setViewMode('cards')}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                    viewMode === 'cards' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                                }`}
                                title="Visualização em Cards"
                            >
                                <LayoutGrid className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Cards</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('table')}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                                    viewMode === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500 hover:text-slate-800'
                                }`}
                                title="Visualização em Tabela"
                            >
                                <List className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Tabela</span>
                            </button>
                        </div>

                        {groupedPlans.length > 1 && (
                            <button
                                type="button"
                                onClick={toggleAllGroups}
                                className="px-2.5 py-2 bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                                title={allCollapsed ? 'Expandir todos os grupos' : 'Recolher todos os grupos'}
                            >
                                {allCollapsed ? <ChevronsUpDown className="w-3.5 h-3.5" /> : <ChevronsDownUp className="w-3.5 h-3.5" />}
                                <span className="hidden md:inline">{allCollapsed ? 'Expandir' : 'Recolher'}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Chips Rápidos de Especialidade */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
                    <button
                        type="button"
                        onClick={() => setSelectedSpecialtyFilter('ALL')}
                        className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap transition-all cursor-pointer ${
                            selectedSpecialtyFilter === 'ALL'
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        Todas ({plansByUnit.length})
                    </button>
                    {specialtyChips.map(chip => {
                        const isActive = selectedSpecialtyFilter === chip.id;
                        const style = getSpecialtyStyle(chip.name);
                        return (
                            <button
                                key={chip.id}
                                type="button"
                                onClick={() => setSelectedSpecialtyFilter(isActive ? 'ALL' : chip.id)}
                                className={`px-3 py-1 rounded-full text-xs font-bold border whitespace-nowrap flex items-center gap-1.5 transition-all cursor-pointer ${
                                    isActive
                                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-white' : style.dot}`} />
                                <span>{chip.name}</span>
                                <span className={`text-[10px] ${isActive ? 'text-blue-100' : 'text-slate-400'}`}>
                                    ({chip.count})
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Grupos por Especialidade (Accordions) */}
            {groupedPlans.length > 0 ? (
                <div className="space-y-4">
                    {groupedPlans.map(group => {
                        const isCollapsed = Boolean(collapsedGroups[group.id]);
                        const style = getSpecialtyStyle(group.name);

                        return (
                            <section
                                key={group.id}
                                className={`bg-white rounded-2xl border ${style.border} shadow-2xs overflow-hidden transition-all`}
                            >
                                {/* Cabeçalho do Grupo */}
                                <div className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 ${style.headerBg} border-b border-slate-100`}>
                                    <button
                                        type="button"
                                        onClick={() => toggleGroup(group.id)}
                                        className="flex items-center gap-2.5 text-left flex-1 min-w-[200px] cursor-pointer"
                                        aria-expanded={!isCollapsed}
                                    >
                                        <span className="p-1 rounded-lg bg-white/80 border border-slate-200/70 text-slate-600">
                                            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                        </span>
                                        <span className={`w-2.5 h-2.5 rounded-full ${style.dot} shrink-0`} />
                                        <h2 className="text-sm sm:text-base font-bold text-slate-900">{group.name}</h2>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${style.badge}`}>
                                            {group.items.length} {group.items.length === 1 ? 'plano' : 'planos'}
                                        </span>
                                        <span className="hidden sm:inline text-xs font-mono text-slate-500 ml-1">
                                            {group.minPrice === group.maxPrice
                                                ? `R$ ${group.minPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                                : `R$ ${group.minPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} – R$ ${group.maxPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                                            }
                                        </span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleOpenPlanModal(undefined, { specialtyId: group.id })}
                                        className="px-3 py-1.5 bg-white hover:bg-blue-50 text-blue-700 border border-blue-200/80 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Novo em {group.name}
                                    </button>
                                </div>

                                {/* Conteúdo do Grupo */}
                                {!isCollapsed && (
                                    viewMode === 'cards' ? (
                                        <div className="p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                            {group.items.map(plan => {
                                                const unitPrice = plan.sessions > 0 ? plan.price / plan.sessions : 0;
                                                const unitBadge = plan.unitId ? unitNameById.get(plan.unitId) || 'Unidade' : 'Todas as Unidades';
                                                const isUnitExclusive = Boolean(plan.unitId);

                                                return (
                                                    <div
                                                        key={plan.id}
                                                        className={`bg-white border rounded-xl p-4 hover:shadow-md hover:border-blue-200 transition-all flex flex-col justify-between gap-3 ${
                                                            plan.active === false ? 'opacity-60 border-dashed border-slate-300' : 'border-slate-200/80'
                                                        }`}
                                                    >
                                                        <div className="space-y-2">
                                                            {/* Badges + Ações */}
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                                                        isUnitExclusive
                                                                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                                            : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                    }`}>
                                                                        <Building2 className="w-2.5 h-2.5" />
                                                                        {unitBadge}
                                                                    </span>
                                                                    {Array.isArray(plan.modalityQuotas) && plan.modalityQuotas.length > 0 && (
                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                            <Layers className="w-2.5 h-2.5" />
                                                                            Combo ({plan.modalityQuotas.length})
                                                                        </span>
                                                                    )}
                                                                    {plan.active === false && (
                                                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-50 text-red-600 border border-red-200">
                                                                            Inativo
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                <div className="flex items-center gap-0.5 shrink-0">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenPlanModal(plan)}
                                                                        className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                                        title="Editar plano"
                                                                    >
                                                                        <Edit3 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleOpenPlanModal(undefined, { duplicateFrom: plan })}
                                                                        className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                                                        title="Duplicar plano (ex.: para outra unidade)"
                                                                    >
                                                                        <Copy className="w-3.5 h-3.5" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeletePlan(plan.id)}
                                                                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                                        title="Excluir plano"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            <h3 className="font-bold text-slate-900 text-sm leading-snug">{plan.name}</h3>

                                                            {Array.isArray(plan.modalityQuotas) && plan.modalityQuotas.length > 0 && (
                                                                <div className="flex flex-wrap gap-1">
                                                                    {plan.modalityQuotas.map((q, idx) => (
                                                                        <span key={`${q.modality}-${idx}`} className="text-[10px] font-semibold bg-indigo-50/70 text-indigo-800 px-2 py-0.5 rounded border border-indigo-100">
                                                                            {q.modality}: {q.totalSessions}x
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            )}

                                                            {plan.description && (
                                                                <p className="text-[11px] text-slate-500 line-clamp-2">{plan.description}</p>
                                                            )}
                                                        </div>

                                                        <div className="flex items-end justify-between border-t border-slate-100 pt-2.5">
                                                            <div>
                                                                <p className="text-[10px] text-slate-400 uppercase font-bold">Sessões</p>
                                                                <p className="font-bold text-xs text-slate-800">
                                                                    {plan.sessions} {plan.sessions === 1 ? 'sessão' : 'sessões'}
                                                                </p>
                                                                {unitPrice > 0 && (
                                                                    <p className="text-[10px] font-mono text-slate-500">
                                                                        R$ {unitPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/aula
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="text-[10px] text-slate-400 uppercase font-bold">Valor Total</p>
                                                                <p className="font-bold text-base font-mono text-emerald-600">
                                                                    R$ {Number(plan.price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-xs border-collapse">
                                                <thead>
                                                    <tr className="bg-slate-50/80 text-[10px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-100">
                                                        <th className="py-2.5 px-4">Plano / Serviço</th>
                                                        <th className="py-2.5 px-3">Unidade</th>
                                                        <th className="py-2.5 px-3 text-center">Sessões</th>
                                                        <th className="py-2.5 px-3 text-right">Valor / Aula</th>
                                                        <th className="py-2.5 px-3 text-right">Valor Total</th>
                                                        <th className="py-2.5 px-4 text-right">Ações</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100">
                                                    {group.items.map(plan => {
                                                        const unitPrice = plan.sessions > 0 ? plan.price / plan.sessions : 0;
                                                        const unitBadge = plan.unitId ? unitNameById.get(plan.unitId) || 'Unidade' : 'Todas as Unidades';
                                                        const isUnitExclusive = Boolean(plan.unitId);

                                                        return (
                                                            <tr key={plan.id} className="hover:bg-slate-50/70 transition-colors">
                                                                <td className="py-2.5 px-4">
                                                                    <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                                                                        <span>{plan.name}</span>
                                                                        {Array.isArray(plan.modalityQuotas) && plan.modalityQuotas.length > 0 && (
                                                                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                                                Combo
                                                                            </span>
                                                                        )}
                                                                        {plan.active === false && (
                                                                            <span className="px-1.5 py-0.2 rounded text-[10px] font-bold bg-red-50 text-red-600 border border-red-200">
                                                                                Inativo
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {plan.description && (
                                                                        <p className="text-[11px] text-slate-400 truncate max-w-md">{plan.description}</p>
                                                                    )}
                                                                </td>
                                                                <td className="py-2.5 px-3 whitespace-nowrap">
                                                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                                                        isUnitExclusive
                                                                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                                            : 'bg-slate-50 text-slate-600 border-slate-200'
                                                                    }`}>
                                                                        <Building2 className="w-2.5 h-2.5" />
                                                                        {unitBadge}
                                                                    </span>
                                                                </td>
                                                                <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-700 whitespace-nowrap">
                                                                    {plan.sessions}
                                                                </td>
                                                                <td className="py-2.5 px-3 text-right font-mono text-slate-600 whitespace-nowrap">
                                                                    R$ {unitPrice.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                </td>
                                                                <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 whitespace-nowrap">
                                                                    R$ {Number(plan.price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                                                </td>
                                                                <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                                                    <div className="inline-flex items-center gap-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenPlanModal(plan)}
                                                                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                                                                            title="Editar plano"
                                                                        >
                                                                            <Edit3 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleOpenPlanModal(undefined, { duplicateFrom: plan })}
                                                                            className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors cursor-pointer"
                                                                            title="Duplicar plano"
                                                                        >
                                                                            <Copy className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleDeletePlan(plan.id)}
                                                                            className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                                                            title="Excluir plano"
                                                                        >
                                                                            <Trash2 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )
                                )}
                            </section>
                        );
                    })}
                </div>
            ) : (
                <div className="bg-white rounded-2xl p-12 text-center border border-slate-200/80 shadow-xs">
                    <CreditCard className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm font-bold text-slate-800">Nenhum plano encontrado para os filtros atuais</p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">
                        {searchQuery || selectedSpecialtyFilter !== 'ALL'
                            ? 'Tente limpar a busca ou escolher outra unidade/especialidade.'
                            : 'Clique abaixo para cadastrar o primeiro plano desta unidade.'}
                    </p>
                    <div className="flex items-center justify-center gap-2">
                        {(searchQuery || selectedSpecialtyFilter !== 'ALL') && (
                            <button
                                type="button"
                                onClick={() => { setSearchQuery(''); setSelectedSpecialtyFilter('ALL'); }}
                                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
                            >
                                Limpar filtros
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => handleOpenPlanModal()}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
                        >
                            <Plus className="w-4 h-4" /> Novo Plano
                        </button>
                    </div>
                </div>
            )}

            {/* Modal: Gerenciar Especialidades */}
            {isSpecialtiesModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-xs" onClick={() => setIsSpecialtiesModalOpen(false)} />
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg relative z-10 flex flex-col max-h-[85vh] overflow-hidden animate-fade-in">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
                            <div className="flex items-center gap-2.5">
                                <Tag className="w-5 h-5 text-blue-600" />
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base">Gerenciar Especialidades</h3>
                                    <p className="text-[11px] text-slate-500">Áreas clínicas usadas para agrupar planos e agendamentos.</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsSpecialtiesModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 space-y-4 overflow-y-auto">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    className="flex-1 px-3.5 py-2 border border-slate-200 rounded-xl text-xs font-medium bg-white text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500"
                                    placeholder="Nova especialidade (ex.: RPG, Acupuntura)..."
                                    value={newSpecialtyName}
                                    onChange={(e) => setNewSpecialtyName(e.target.value)}
                                    onKeyDown={(e) => e.key === 'Enter' && handleAddSpecialty()}
                                />
                                <button
                                    type="button"
                                    onClick={handleAddSpecialty}
                                    disabled={!newSpecialtyName.trim()}
                                    className="bg-blue-600 text-white px-4 py-2 rounded-xl hover:bg-blue-700 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" /> Adicionar
                                </button>
                            </div>

                            <div className="space-y-1.5">
                                {specialties.map(spec => {
                                    const count = plans.filter(p => p.specialtyId === spec.id).length;
                                    const style = getSpecialtyStyle(spec.name);
                                    return (
                                        <div key={spec.id} className="flex justify-between items-center bg-slate-50/70 px-3.5 py-2.5 rounded-xl border border-slate-100 hover:bg-white hover:border-slate-200 transition-all">
                                            <div className="flex items-center gap-2.5">
                                                <span className={`w-2 h-2 rounded-full ${style.dot}`} />
                                                <span className="text-xs font-bold text-slate-800">{spec.name}</span>
                                                <span className="text-[10px] font-semibold text-slate-400">
                                                    {count} {count === 1 ? 'plano' : 'planos'}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteSpecialty(spec.id)}
                                                className="text-slate-400 hover:text-red-500 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                                                title="Excluir especialidade"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Modal: Criar / Editar Plano */}
            {isPlanModalOpen && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-xs transition-opacity" onClick={() => setIsPlanModalOpen(false)} />

                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl relative z-10 animate-fade-in flex flex-col max-h-[90vh] overflow-hidden">
                        <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 bg-slate-50/60">
                            <h3 className="font-bold text-slate-900 text-lg">
                                {editingPlan.id ? 'Editar Plano de Atendimento' : 'Novo Plano de Atendimento'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setIsPlanModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSavePlan} className="overflow-y-auto p-5 sm:p-6 space-y-5">
                            <div className="space-y-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Nome do Plano *</label>
                                    <input
                                        type="text"
                                        required
                                        className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-medium text-slate-900 placeholder:text-slate-400"
                                        placeholder="Ex: PILATES 2X NA SEMANA/6 MESES"
                                        value={editingPlan.name || ''}
                                        onChange={e => setEditingPlan({ ...editingPlan, name: e.target.value })}
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Especialidade</label>
                                        <select
                                            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-semibold text-slate-900 bg-white cursor-pointer"
                                            value={editingPlan.specialtyId || ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, specialtyId: e.target.value })}
                                        >
                                            <option value="">Selecione...</option>
                                            {specialties.map(spec => (
                                                <option key={spec.id} value={spec.id}>{spec.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Unidade de Validade</label>
                                        <select
                                            className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-semibold text-slate-900 bg-white cursor-pointer"
                                            value={editingPlan.unitId || ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, unitId: e.target.value || null })}
                                        >
                                            <option value="">Todas as Unidades (Compartilhado)</option>
                                            {units.map(u => (
                                                <option key={u.id} value={u.id}>{getShortUnitLabel(u.name)}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2">
                                    <input
                                        type="checkbox"
                                        id="planActivePage"
                                        checked={editingPlan.active !== false}
                                        onChange={e => setEditingPlan({ ...editingPlan, active: e.target.checked })}
                                        className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <label htmlFor="planActivePage" className="text-xs font-semibold text-slate-700 cursor-pointer">
                                        Plano Ativo para Venda
                                    </label>
                                </div>

                                {/* Plano Combo (múltiplas modalidades) */}
                                <div className="bg-indigo-50/50 border border-indigo-200/80 rounded-2xl p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-indigo-900">
                                            <input
                                                type="checkbox"
                                                checked={Array.isArray(editingPlan.modalityQuotas) && editingPlan.modalityQuotas.length > 0}
                                                onChange={e => {
                                                    if (e.target.checked) {
                                                        const initial: PlanModalityQuota[] = [
                                                            { modality: '', totalSessions: 0, remainingSessions: 0 }
                                                        ];
                                                        setEditingPlan({ ...editingPlan, modalityQuotas: initial, sessions: 0 });
                                                    } else {
                                                        setEditingPlan({ ...editingPlan, modalityQuotas: null });
                                                    }
                                                }}
                                                className="w-4 h-4 rounded text-indigo-600 cursor-pointer"
                                            />
                                            <span>Plano Combo (múltiplas modalidades — ex.: Hidroginástica 2x + Pilates 1x)</span>
                                        </label>
                                        {Array.isArray(editingPlan.modalityQuotas) && editingPlan.modalityQuotas.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const next = [
                                                        ...(editingPlan.modalityQuotas || []),
                                                        { modality: '', totalSessions: 0, remainingSessions: 0 }
                                                    ];
                                                    const sum = next.reduce((acc, q) => acc + Number(q.totalSessions || 0), 0);
                                                    setEditingPlan({ ...editingPlan, modalityQuotas: next, sessions: sum });
                                                }}
                                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold rounded-lg cursor-pointer shrink-0"
                                            >
                                                + Modalidade
                                            </button>
                                        )}
                                    </div>

                                    {Array.isArray(editingPlan.modalityQuotas) && editingPlan.modalityQuotas.length > 0 && (
                                        <div className="space-y-2">
                                            <div className="grid grid-cols-12 gap-2 text-[10px] font-bold uppercase text-indigo-700 px-1">
                                                <span className="col-span-6">Modalidade</span>
                                                <span className="col-span-2">Sessões</span>
                                                <span className="col-span-3">Valor alocado R$ (opc.)</span>
                                                <span className="col-span-1"></span>
                                            </div>
                                            {editingPlan.modalityQuotas.map((q, idx) => {
                                                const opts = Array.from(new Set([
                                                    ...specialties.map(s => s.name),
                                                    q.modality
                                                ].filter(Boolean)));
                                                return (
                                                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                                        <select
                                                            value={q.modality}
                                                            onChange={e => {
                                                                const next = editingPlan.modalityQuotas!.map((item, i) => i === idx ? { ...item, modality: e.target.value } : item);
                                                                setEditingPlan({ ...editingPlan, modalityQuotas: next });
                                                            }}
                                                            className="col-span-6 px-2.5 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                        >
                                                            <option value="">Selecione a modalidade...</option>
                                                            {opts.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                                                        </select>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            value={q.totalSessions}
                                                            onChange={e => {
                                                                const val = Math.max(1, parseInt(e.target.value) || 0);
                                                                const next = editingPlan.modalityQuotas!.map((item, i) => i === idx ? { ...item, totalSessions: val, remainingSessions: val } : item);
                                                                const sum = next.reduce((acc, item) => acc + Number(item.totalSessions || 0), 0);
                                                                setEditingPlan({ ...editingPlan, modalityQuotas: next, sessions: sum });
                                                            }}
                                                            className="col-span-2 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-semibold text-slate-900"
                                                        />
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            step="0.01"
                                                            placeholder="Proporcional"
                                                            value={q.allocatedValue ?? ''}
                                                            onChange={e => {
                                                                const raw = e.target.value;
                                                                const next = editingPlan.modalityQuotas!.map((item, i) => i === idx ? { ...item, allocatedValue: raw === '' ? undefined : Math.max(0, parseFloat(raw)) } : item);
                                                                setEditingPlan({ ...editingPlan, modalityQuotas: next });
                                                            }}
                                                            className="col-span-3 px-2 py-1.5 bg-white border border-indigo-200 rounded-lg text-xs font-mono text-slate-900"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                const next = editingPlan.modalityQuotas!.filter((_, i) => i !== idx);
                                                                const sum = next.reduce((acc, item) => acc + Number(item.totalSessions || 0), 0);
                                                                setEditingPlan({ ...editingPlan, modalityQuotas: next.length > 0 ? next : null, ...(next.length > 0 ? { sessions: sum } : {}) });
                                                            }}
                                                            className="col-span-1 p-1.5 text-red-500 hover:bg-red-50 rounded-lg flex justify-center cursor-pointer"
                                                            title="Remover modalidade"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Nº de Sessões *</label>
                                        <input
                                            type="number"
                                            min="1"
                                            required
                                            disabled={Array.isArray(editingPlan.modalityQuotas) && editingPlan.modalityQuotas.length > 0}
                                            className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-medium text-slate-900 disabled:bg-slate-100 disabled:text-slate-500"
                                            value={editingPlan.sessions || ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, sessions: parseInt(e.target.value) || 0 })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Preço Total (R$) *</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            required
                                            className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-mono font-semibold text-slate-900"
                                            value={editingPlan.price ?? ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, price: parseFloat(e.target.value) || 0 })}
                                        />
                                    </div>
                                    <div className="px-3.5 py-2.5 bg-emerald-50/70 border border-emerald-200/70 rounded-xl">
                                        <span className="block text-[10px] font-bold uppercase text-emerald-700">Valor por Aula</span>
                                        <span className="text-sm font-mono font-bold text-emerald-800">
                                            R$ {modalUnitPricePreview.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50/80 rounded-2xl border border-slate-100">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Renovação Automática</label>
                                        <select
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium text-slate-900 bg-white"
                                            value={editingPlan.autoRenew || 'none'}
                                            onChange={e => setEditingPlan({ ...editingPlan, autoRenew: e.target.value as any })}
                                        >
                                            <option value="none">Sem Renovação Automática</option>
                                            <option value="monthly">Mensal</option>
                                            <option value="quarterly">Trimestral</option>
                                            <option value="semiannual">Semestral</option>
                                            <option value="annual">Anual</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Aviso Prévio (Dias)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="Ex: 5"
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium text-slate-900 bg-white"
                                            value={editingPlan.alertDaysBefore || ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, alertDaysBefore: parseInt(e.target.value) || 0 })}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Lançamento Financeiro</label>
                                        <select
                                            className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none text-xs font-medium text-slate-900 bg-white"
                                            value={editingPlan.financialLaunchType || 'total'}
                                            onChange={e => setEditingPlan({ ...editingPlan, financialLaunchType: e.target.value as any })}
                                        >
                                            <option value="total">Valor Total do Pacote</option>
                                            <option value="per_session">Por Sessão Realizada</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-emerald-50/50 rounded-2xl border border-emerald-100">
                                    <div>
                                        <label className="block text-xs font-bold text-emerald-900 uppercase tracking-wider mb-1.5">Tipo de Comissão</label>
                                        <select
                                            className="w-full px-3 py-2 border border-emerald-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-xs font-medium text-slate-900 bg-white"
                                            value={editingPlan.commissionType || 'none'}
                                            onChange={e => setEditingPlan({ ...editingPlan, commissionType: e.target.value as any })}
                                        >
                                            <option value="none">Sem Comissão Extra</option>
                                            <option value="percentage">Percentual sobre a sessão (%)</option>
                                            <option value="fixed">Valor Fixo por sessão (R$)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-emerald-900 uppercase tracking-wider mb-1.5">
                                            {editingPlan.commissionType === 'percentage' ? 'Percentual (%)' : 'Valor da Comissão (R$)'}
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            disabled={!editingPlan.commissionType || editingPlan.commissionType === 'none'}
                                            placeholder="Ex: 30"
                                            className="w-full px-3 py-2 border border-emerald-200 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-xs font-medium text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                                            value={editingPlan.commissionValue || ''}
                                            onChange={e => setEditingPlan({ ...editingPlan, commissionValue: parseFloat(e.target.value) || 0 })}
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">Descrição</label>
                                    <textarea
                                        rows={2}
                                        className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all text-xs font-medium text-slate-900 placeholder:text-slate-400"
                                        placeholder="Descreva o tratamento incluso no pacote..."
                                        value={editingPlan.description || ''}
                                        onChange={e => setEditingPlan({ ...editingPlan, description: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setIsPlanModalOpen(false)}
                                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingPlan}
                                    className="px-5 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 shadow-xs transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                                >
                                    {savingPlan ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Salvando...
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-4 h-4" />
                                            Salvar Plano
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Confirm Modal */}
            <ConfirmModal
                isOpen={confirmModal.isOpen}
                onClose={closeConfirmModal}
                onConfirm={confirmModal.onConfirm}
                title={confirmModal.title}
                description={confirmModal.description}
                confirmLabel="Remover"
                variant="danger"
            />
        </div>
    );
};

export default PlansAndServices;
