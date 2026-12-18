
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Calendar,
  DollarSign,
  Activity,
  ArrowUpRight,
  Megaphone,
  Plus,
  Trash2,
  Clock,
  AlertTriangle,
  X
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { UnitId, Announcement, Patient, Session, Revenue } from '../types';
import { patientsApi, sessionsApi } from '../src/services/api';
import { revenuesApi } from '../src/services/financial-api';
import { ConfirmModal } from './ConfirmModal';
import { getPlanRenewalStatus, formatIsoToBr, getLocalTodayIso } from '../src/utils/planCalculations';

interface DashboardProps {
  currentUnit: UnitId;
  announcements: Announcement[];
  onAddAnnouncement: (a: Announcement) => void;
  onDeleteAnnouncement: (id: string) => void;
  canManageAnnouncements?: boolean;
}

const Dashboard: React.FC<DashboardProps> = ({
  currentUnit,
  announcements,
  onAddAnnouncement,
  onDeleteAnnouncement,
  canManageAnnouncements = false
}) => {
  const navigate = useNavigate();
  const [patients, setPatients] = useState<Patient[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [revenues, setRevenues] = useState<Revenue[]>([]);
  const [loading, setLoading] = useState(true);

  // Load data from Supabase
  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        const [patientsData, sessionsData, revenuesData] = await Promise.all([
          patientsApi.getAll(),
          sessionsApi.getAll(),
          revenuesApi.getAll(currentUnit === 'ALL' ? {} : { unitId: currentUnit }) // Fetch revenues for current unit
        ]);
        setPatients(patientsData);
        setSessions(sessionsData);
        setRevenues(revenuesData);
      } catch (error) {
        console.error('Error loading dashboard data:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [currentUnit]);

  // Calculate metrics
  const filteredSessions = sessions.filter(s => currentUnit === 'ALL' ? true : s.unitId === currentUnit);
  const todayIso = getLocalTodayIso();
  const todaySessions = filteredSessions.filter(s => s.date === todayIso).length;

  const filteredPatients = patients.filter(p => currentUnit === 'ALL' ? true : p.unitId === currentUnit);
  const activePatients = filteredPatients.filter(p => p.status === 'Active').length;

  // Calculate monthly revenue from completed sessions
  const thisMonth = new Date().toISOString().substring(0, 7); // YYYY-MM
  const monthlyCompletedSessions = filteredSessions.filter(s =>
    s.date.startsWith(thisMonth) && s.status === 'Realizada'
  ).length;

  // Calculate revenue from REAL revenues table + patient_plans paid in this month
  const plansRevenue = filteredPatients.reduce((sum, p) => {
    const plan = p.plan;
    if (plan && plan.totalPaid && plan.paymentDate && plan.paymentDate.startsWith(thisMonth)) {
      return sum + Number(plan.totalPaid);
    }
    return sum;
  }, 0);

  const directRevenue = revenues
    .filter(r => r.revenueDate && r.revenueDate.startsWith(thisMonth))
    .reduce((sum, r) => sum + r.amount, 0);

  const monthlyRevenue = directRevenue + plansRevenue;

  // Calculate no-show rate
  const totalSessions = filteredSessions.length;
  const noShows = filteredSessions.filter(s => s.status === 'Falta').length;
  const noShowRate = totalSessions > 0 ? ((noShows / totalSessions) * 100).toFixed(1) : '0.0';

  // Generate week data for chart
  const getLastWeekDates = () => {
    const dates = [];
    for (let i = 6; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      dates.push(date);
    }
    return dates;
  };

  const weekData = getLastWeekDates().map(date => {
    const dateStr = date.toISOString().split('T')[0];
    const dayName = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][date.getDay()];
    const count = sessions.filter(s =>
      (currentUnit === 'ALL' ? true : s.unitId === currentUnit) &&
      s.date === dateStr &&
      s.status === 'Realizada'
    ).length;

    return { name: dayName, sessions: count };
  });

  // Pacientes com plano real, priorizados por SALDO restante (saldo manda na renovação/cobrança)
  const patientsWithPlans = filteredPatients
    .map(p => ({ patient: p, renewal: getPlanRenewalStatus(p.plan) }))
    .filter(item => item.renewal.state !== 'none')
    .sort((a, b) => {
      const priority: Record<string, number> = {
        needs_renewal: 0,
        ending_soon: 1,
        extended_balance: 2,
        active: 3,
        none: 4
      };
      const diff = (priority[a.renewal.state] ?? 4) - (priority[b.renewal.state] ?? 4);
      if (diff !== 0) return diff;
      return a.renewal.remainingSessions - b.renewal.remainingSessions;
    })
    .slice(0, 7);

  const handleNewSession = () => {
    navigate('/agenda?action=new');
  };




  // Modal State
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [announcementToDelete, setAnnouncementToDelete] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annRole, setAnnRole] = useState<'all' | 'admin' | 'secretary' | 'professional'>('all');

  const handleAddClick = () => {
    setAnnTitle('');
    setAnnMessage('');
    setAnnRole('all');
    setShowAddModal(true);
  };

  const handleSaveAnnouncement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;

    onAddAnnouncement({
      id: crypto.randomUUID(),
      title: annTitle.trim(),
      message: annMessage.trim(),
      targetRole: annRole,
      createdAt: new Date().toISOString()
    });
    setShowAddModal(false);
  };

  const handleDeleteClick = (id: string) => {
    setAnnouncementToDelete(id);
    setShowConfirmModal(true);
  };

  const confirmDelete = () => {
    if (announcementToDelete) {
      onDeleteAnnouncement(announcementToDelete);
      setAnnouncementToDelete(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-gray-500">Carregando dashboard...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Visão Geral</h1>
        <p className="text-gray-500">Acompanhe o desempenho da unidade hoje.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Sessões Hoje"
          value={todaySessions.toString()}
          icon={<Calendar className="h-5 w-5 text-blue-600" />}
          trend={`${filteredSessions.length} total esta semana`}
          color="blue"
        />
        <KpiCard
          title="Faturamento (Mês)"
          value={`R$ ${monthlyRevenue.toLocaleString('pt-BR')}`}
          icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
          trend={`${monthlyCompletedSessions} sessões realizadas`}
          color="green"
        />
        <KpiCard
          title="Pacientes Ativos"
          value={activePatients.toString()}
          icon={<Users className="h-5 w-5 text-purple-600" />}
          trend={`${patients.length} total cadastrados`}
          color="purple"
        />
        <KpiCard
          title="Taxa de Faltas"
          value={`${noShowRate}%`}
          icon={<Activity className="h-5 w-5 text-orange-600" />}
          trend={parseFloat(noShowRate) > 5 ? "Atenção necessária" : "Dentro do esperado"}
          color="orange"
          alert={parseFloat(noShowRate) > 5}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart Section */}
        <div className="lg:col-span-2 bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="font-semibold text-gray-900">Sessões Realizadas (Semana)</h3>
            <span className="text-sm text-gray-500 bg-gray-50 px-2 py-1 rounded">Últimos 7 dias</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekData}>
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#6B7280', fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: '#F3F4F6' }}
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="sessions" radius={[4, 4, 0, 0]} barSize={32}>
                  {weekData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill="#2563EB" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Actions & Info */}
        <div className="space-y-6">
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col">
            <h3 className="font-semibold text-gray-900 mb-4">Ações Rápidas</h3>
            <div className="space-y-3 mb-6">
              <button
                onClick={handleNewSession}
                className="w-full flex items-center justify-between p-3 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors font-medium"
              >
                <span>Nova Sessão</span>
                <ArrowUpRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => navigate('/pacientes')}
                className="w-full flex items-center justify-between p-3 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium"
              >
                <span>Cadastrar Paciente</span>
                <Users className="h-4 w-4" />
              </button>
            </div>

            <h3 className="font-semibold text-gray-900 mb-4 border-t pt-5 border-gray-100 flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Sessões Restantes
            </h3>
            <div className="flex-1 overflow-y-auto space-y-3 max-h-80 pr-1 custom-scrollbar">
              {patientsWithPlans.map(({ patient, renewal }) => {
                const isNeedsRenewal = renewal.state === 'needs_renewal';
                const isEndingSoon = renewal.state === 'ending_soon';
                const isExtendedBalance = renewal.state === 'extended_balance';
                const expDateFormatted = patient.plan?.expiresAt ? formatIsoToBr(patient.plan.expiresAt) : '';

                return (
                  <div key={patient.id} className={`p-3 rounded-lg border flex items-center justify-between transition-colors hover:bg-gray-50 ${
                    isNeedsRenewal ? 'bg-red-50/50 border-red-100' :
                    isEndingSoon ? 'bg-orange-50/50 border-orange-100' :
                    isExtendedBalance ? 'bg-blue-50/40 border-blue-100' :
                      'bg-white border-gray-100'
                    }`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${isNeedsRenewal ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'}`}>
                        {patient.photoUrl ? (
                          <img src={patient.photoUrl} alt={patient.name} className="w-full h-full rounded-full object-cover" />
                        ) : (
                          patient.name.charAt(0)
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-sm text-gray-900">{patient.name}</p>
                        <p className="text-xs text-gray-500">{patient.plan!.name}</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${
                        isNeedsRenewal ? 'bg-red-100 text-red-700' :
                        isEndingSoon ? 'bg-orange-100 text-orange-700' :
                        'bg-blue-50 text-blue-700'
                        }`}>
                        {renewal.remainingSessions} restantes
                      </span>
                      <div className="mt-1">
                        {isNeedsRenewal ? (
                          <span className="text-[10px] text-red-600 font-medium flex items-center justify-end gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Saldo encerrado • Renovar
                          </span>
                        ) : isEndingSoon ? (
                          <span className="text-[10px] block text-orange-600 font-medium">
                            {renewal.label}
                          </span>
                        ) : isExtendedBalance ? (
                          <span className="text-[10px] block text-blue-700 font-medium" title="Data prevista passou, mas paciente ainda possui sessões pagas (atestado/reposição/recesso)">
                            Com saldo • Reposição
                          </span>
                        ) : expDateFormatted ? (
                          <span className="text-[10px] block text-gray-400">
                            Previsão: {expDateFormatted}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
              {patientsWithPlans.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center bg-gray-50 rounded-lg border border-dashed border-gray-200">
                  <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center mb-2">
                    <Users className="w-5 h-5 text-gray-400" />
                  </div>
                  <p className="text-sm text-gray-500 font-medium">Nenhum plano ativo.</p>
                </div>
              )}
            </div>
          </div>

          {/* Admin Announcements Card */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col h-fit">
            <div className="flex justify-between items-center mb-6">
              <h3 className="font-bold text-gray-900 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-orange-500" />
                Gestão de Avisos

              </h3>
              {canManageAnnouncements && (
                <button onClick={handleAddClick} className="text-blue-600 hover:text-blue-800 transition-colors" title="Adicionar novo aviso">
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="space-y-3">
              {announcements.map(ann => (
                <div key={ann.id} className="p-4 bg-gray-50 rounded-lg border border-gray-100 relative group">
                  <p className="font-bold text-sm text-gray-900 mb-1">{ann.title}</p>
                  <p className="text-xs text-gray-500 leading-relaxed">{ann.message}</p>

                  {canManageAnnouncements && (
                    <button
                      onClick={() => handleDeleteClick(ann.id)}
                      className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all p-1"
                      title="Remover aviso"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {announcements.length === 0 && (
                <div className="text-center py-4 text-sm text-gray-400 italic">
                  Nenhum aviso cadastrado.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add Announcement Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-gray-900 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-orange-500" />
                Novo Aviso Geral
              </h3>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Título do Aviso</label>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={e => setAnnTitle(e.target.value)}
                  placeholder="Ex: Treinamento interno, feriado..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Mensagem</label>
                <textarea
                  required
                  rows={3}
                  value={annMessage}
                  onChange={e => setAnnMessage(e.target.value)}
                  placeholder="Descreva o comunicado detalhado..."
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Destinatários</label>
                <select
                  value={annRole}
                  onChange={e => setAnnRole(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold bg-white text-gray-800 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="all">Todos os Usuários</option>
                  <option value="admin">Apenas Administradores</option>
                  <option value="secretary">Apenas Recepção / Secretaria</option>
                  <option value="professional">Apenas Fisioterapeutas</option>
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 border border-gray-200 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-50 transition-all cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                >
                  Publicar Aviso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Modal */}
      <ConfirmModal
        isOpen={showConfirmModal}
        onClose={() => setShowConfirmModal(false)}
        onConfirm={confirmDelete}
        title="Remover Aviso"
        description="Tem certeza que deseja remover este aviso? Esta ação não pode ser desfeita."
        confirmLabel="Remover"
        variant="danger"
      />
    </div>
  );
};

const KpiCard = ({ title, value, icon, trend, color, alert = false }: any) => {
  const bgColors: any = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-emerald-50 text-emerald-600',
    purple: 'bg-purple-50 text-purple-600',
    orange: 'bg-orange-50 text-orange-600',
  };

  const iconColors: any = {
    blue: 'text-blue-600 dark:text-blue-300',
    green: 'text-emerald-600 dark:text-emerald-300',
    purple: 'text-purple-600 dark:text-purple-300',
    orange: 'text-orange-600 dark:text-orange-300',
  }

  return (
    <div className={`bg-white dark:bg-slate-800 p-6 rounded-xl border ${alert ? 'border-orange-200 ring-2 ring-orange-50 dark:border-orange-900/50 dark:ring-orange-900/20' : 'border-gray-200 dark:border-slate-700'} shadow-card hover:shadow-lg transition-all duration-300 group`}>
      <div className="flex justify-between items-start mb-4">
        <div>
          <p className="text-xs font-bold text-gray-500 dark:text-slate-400 uppercase tracking-wider mb-1">{title}</p>
          <h3 className="text-3xl font-bold text-gray-900 dark:text-white tracking-tight">{value}</h3>
        </div>
        <div className={`p-3 rounded-lg ${bgColors[color]} group-hover:scale-110 transition-transform`}>
          {React.cloneElement(icon, { className: `w-6 h-6 ${iconColors[color]}` })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {alert && <span className="flex h-2 w-2 rounded-full bg-orange-500 animate-pulse" />}
        <p className={`text-xs font-medium ${alert ? 'text-orange-700 dark:text-orange-400' : 'text-gray-400 dark:text-slate-500'}`}>
          {trend}
        </p>
      </div>
    </div>
  );
};

export default Dashboard;
