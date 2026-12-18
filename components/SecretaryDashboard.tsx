
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Users,
    Calendar,
    Clock,
    ArrowUpRight,
    CheckCircle2,
    AlertCircle,
    Phone,
    Plus,
    Megaphone,
    Cake,
    MessageCircle
} from 'lucide-react';
import { UnitId, Patient, Session, Announcement, Professional } from '../types';
import { patientsApi, sessionsApi, professionalsApi } from '../src/services/api';
import { getPlanRenewalStatus, getLocalTodayIso, addDaysToIso } from '../src/utils/planCalculations';

interface SecretaryDashboardProps {
    currentUnit: UnitId;
    announcements: Announcement[];
}

const SecretaryDashboard: React.FC<SecretaryDashboardProps> = ({ currentUnit, announcements }) => {
    const navigate = useNavigate();
    const [patients, setPatients] = useState<Patient[]>([]);
    const [sessions, setSessions] = useState<Session[]>([]);
    const [professionals, setProfessionals] = useState<Professional[]>([]);
    const [loading, setLoading] = useState(true);
    const [birthdayFilter, setBirthdayFilter] = useState<'today' | 'week'>('today');

    const today = getLocalTodayIso();

    useEffect(() => {
        async function loadData() {
            try {
                setLoading(true);
                const [patientsData, sessionsData, profsData] = await Promise.all([
                    patientsApi.getLightList(),
                    sessionsApi.getAll({
                        startDate: today,
                        endDate: today,
                        ...(currentUnit === 'ALL' ? {} : { unitId: currentUnit })
                    }),
                    professionalsApi.getAll()
                ]);
                setPatients(patientsData);
                setSessions(sessionsData);
                setProfessionals(profsData);
            } catch (error) {
                console.error('Error loading data:', error);
            } finally {
                setLoading(false);
            }
        }
        loadData();
    }, [currentUnit, today]);

    const patientsById = new Map<string, Patient>();
    patients.forEach(p => patientsById.set(p.id, p));
    const professionalsById = new Map<string, Professional>();
    professionals.forEach(pr => professionalsById.set(pr.id, pr));

    // Today's sessions (desconsidera canceladas, bloqueios de horário e deduplica por ID)
    const sessionMap = new Map<string, Session>();
    sessions.forEach(s => {
        if (
            (currentUnit === 'ALL' || s.unitId === currentUnit) &&
            s.date === today &&
            s.status !== 'Cancelada' &&
            !s.type?.toLowerCase().includes('bloqueio')
        ) {
            sessionMap.set(s.id, s);
        }
    });

    const todaySessions = Array.from(sessionMap.values()).sort((a, b) => a.time.localeCompare(b.time));

    const confirmedToday = todaySessions.filter(s => s.status === 'Confirmada').length;
    const pendingToday = todaySessions.filter(s => s.status === 'Agendada').length;
    const completedToday = todaySessions.filter(s => s.status === 'Realizada').length;

    // Upcoming sessions (next 3 hours)
    const now = new Date();
    const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
    const upcomingSessions = todaySessions.filter(s => (s.time || '').substring(0, 5) >= currentTime).slice(0, 5);

    // Active patients (filtrados pela unidade selecionada)
    const unitPatients = patients.filter(p => currentUnit === 'ALL' || p.unitId === currentUnit);
    const activePatients = unitPatients.filter(p => p.status === 'Active');

    // Aniversariantes (Hoje e Próximos 7 dias, sem distorção de fuso horário)
    const todayYear = Number(today.slice(0, 4));
    const next7DaysMd = Array.from({ length: 7 }, (_, i) => {
        const iso = addDaysToIso(today, i);
        return { iso, md: iso.slice(5, 10), offset: i };
    });
    const next7MdMap = new Map(next7DaysMd.map(d => [d.md, d]));

    const upcomingBirthdays = unitPatients
        .filter(p => Boolean(p.birthDate))
        .map(p => {
            const cleanBirth = String(p.birthDate).trim().split('T')[0];
            const md = cleanBirth.slice(5, 10);
            const match = next7MdMap.get(md);
            if (!match) return null;
            const birthYear = Number(cleanBirth.slice(0, 4));
            const turningAge = Number.isFinite(birthYear) && birthYear > 1900 && birthYear <= todayYear
                ? todayYear - birthYear
                : null;
            return {
                patient: p,
                isToday: match.offset === 0,
                offset: match.offset,
                dayMonthLabel: `${md.slice(3, 5)}/${md.slice(0, 2)}`,
                turningAge
            };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.offset - b.offset || a.patient.name.localeCompare(b.patient.name));

    const todayBirthdays = upcomingBirthdays.filter(b => b.isToday);
    const displayedBirthdays = birthdayFilter === 'today' ? todayBirthdays : upcomingBirthdays;

    const getBirthdayWhatsappUrl = (patient: Patient) => {
        const digits = (patient.phone || '').replace(/\D/g, '');
        if (!digits) return null;
        const phoneWithDdi = digits.startsWith('55') ? digits : `55${digits}`;
        const firstName = patient.name.trim().split(/\s+/)[0] || patient.name;
        const text = `Olá, ${firstName}! Feliz aniversário! A equipe da FisioStar deseja um dia muito especial, com muita saúde e alegria.`;
        return `https://wa.me/${phoneWithDdi}?text=${encodeURIComponent(text)}`;
    };

    // Pacientes que precisam de atenção de renovação (saldo <= 2) ou prazo estendido com saldo (atestado/reposição)
    const expiringPlans = activePatients
        .map(p => ({ patient: p, renewal: getPlanRenewalStatus(p.plan) }))
        .filter(item =>
            item.renewal.state === 'needs_renewal' ||
            item.renewal.state === 'ending_soon' ||
            item.renewal.state === 'extended_balance'
        )
        .sort((a, b) => {
            const order: Record<string, number> = { needs_renewal: 0, ending_soon: 1, extended_balance: 2 };
            return (order[a.renewal.state] ?? 3) - (order[b.renewal.state] ?? 3);
        })
        .slice(0, 5);

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-gray-500">Carregando...</div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Recepção</h1>
                <p className="text-gray-500">Gerencie os atendimentos de hoje</p>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <QuickStatCard
                    title="Sessões Hoje"
                    value={todaySessions.length.toString()}
                    subtitle={`${completedToday} realizadas`}
                    icon={<Calendar className="h-5 w-5 text-blue-600" />}
                    color="blue"
                />
                <QuickStatCard
                    title="Confirmadas"
                    value={confirmedToday.toString()}
                    subtitle="Chegadas confirmadas"
                    icon={<CheckCircle2 className="h-5 w-5 text-green-600" />}
                    color="green"
                />
                <QuickStatCard
                    title="Pendentes"
                    value={pendingToday.toString()}
                    subtitle="Aguardando confirmação"
                    icon={<Clock className="h-5 w-5 text-orange-600" />}
                    color="orange"
                />
                <QuickStatCard
                    title="Pacientes Ativos"
                    value={activePatients.length.toString()}
                    subtitle="Cadastros ativos"
                    icon={<Users className="h-5 w-5 text-purple-600" />}
                    color="purple"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Main Column - Today's Schedule */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Quick Actions */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <h3 className="font-semibold text-gray-900 mb-4">Ações Rápidas</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <button
                                onClick={() => navigate('/agenda?action=new')}
                                className="flex items-center justify-between p-4 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors font-medium"
                            >
                                <span>Nova Sessão</span>
                                <Plus className="h-5 w-5" />
                            </button>
                            <button
                                onClick={() => navigate('/pacientes')}
                                className="flex items-center justify-between p-4 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors font-medium"
                            >
                                <span>Novo Paciente</span>
                                <Users className="h-5 w-5" />
                            </button>
                            <button
                                onClick={() => navigate('/agenda')}
                                className="flex items-center justify-between p-4 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium"
                            >
                                <span>Ver Agenda</span>
                                <Calendar className="h-5 w-5" />
                            </button>
                            <button
                                onClick={() => navigate('/pacientes')}
                                className="flex items-center justify-between p-4 bg-gray-50 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors font-medium"
                            >
                                <span>Buscar Paciente</span>
                                <ArrowUpRight className="h-5 w-5" />
                            </button>
                        </div>
                    </div>

                    {/* Today's Schedule */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-semibold text-gray-900">Agenda de Hoje</h3>
                            <span className="text-sm text-gray-500 bg-gray-50 px-3 py-1 rounded-full">
                                {today.split('-').reverse().join('/')}
                            </span>
                        </div>

                        <div className="space-y-2 max-h-96 overflow-y-auto">
                            {todaySessions.length === 0 ? (
                                <div className="text-center py-8 text-gray-400">
                                    <Calendar className="h-12 w-12 mx-auto mb-2 opacity-50" />
                                    <p>Nenhuma sessão agendada para hoje</p>
                                </div>
                            ) : (
                                todaySessions.map(session => {
                                    const patient = patientsById.get(session.patientId);
                                    const prof = professionalsById.get(session.professionalId);
                                    const timeHHMM = (session.time || '').substring(0, 5);
                                    const isPast = timeHHMM < currentTime;

                                    return (
                                        <div
                                            key={session.id}
                                            onClick={() => patient ? navigate(`/pacientes?patientId=${patient.id}`) : navigate('/agenda')}
                                            className={`p-4 rounded-lg border transition-all cursor-pointer hover:shadow-xs ${session.status === 'Realizada' ? 'bg-green-50 border-green-200' :
                                                session.status === 'Confirmada' ? 'bg-blue-50 border-blue-200' :
                                                    session.status === 'Falta' ? 'bg-red-50 border-red-200' :
                                                        isPast ? 'bg-gray-50 border-gray-200 opacity-75' :
                                                            'bg-white border-gray-200 hover:border-blue-200'
                                                }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="text-center min-w-[60px] shrink-0">
                                                        <p className="text-lg font-bold text-gray-900">{timeHHMM}</p>
                                                        <p className="text-xs text-gray-500 truncate max-w-[76px]">{session.type}</p>
                                                    </div>
                                                    <div className="border-l border-gray-200 pl-3 min-w-0">
                                                        <p className="font-medium text-gray-900 truncate">{patient?.name || 'Paciente não encontrado'}</p>
                                                        <div className="text-xs text-gray-600 flex items-center gap-2 flex-wrap mt-0.5">
                                                            <span className="flex items-center gap-1">
                                                                <Phone className="h-3 w-3 shrink-0" />
                                                                {patient?.phone || '-'}
                                                            </span>
                                                            {prof && (
                                                                <span className="inline-flex items-center gap-1 text-gray-500">
                                                                    <span>•</span>
                                                                    <span
                                                                        className="w-2 h-2 rounded-full shrink-0"
                                                                        style={{ backgroundColor: prof.color || '#3B82F6' }}
                                                                    />
                                                                    <span className="truncate">{prof.name}</span>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="shrink-0">
                                                    <StatusBadge status={session.status} />
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column - Alerts & Info */}
                <div className="space-y-6">
                    {/* Aniversariantes com envio direto pelo WhatsApp */}
                    <div className="bg-white p-6 rounded-xl border border-pink-200/80 shadow-sm">
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                                <Cake className="h-5 w-5 text-pink-500" />
                                Aniversariantes
                                {todayBirthdays.length > 0 && (
                                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-pink-100 text-pink-700">
                                        {todayBirthdays.length} hoje
                                    </span>
                                )}
                            </h3>
                            <div className="inline-flex bg-gray-100 p-0.5 rounded-lg text-[11px] font-semibold">
                                <button
                                    type="button"
                                    onClick={() => setBirthdayFilter('today')}
                                    className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                                        birthdayFilter === 'today' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
                                    }`}
                                >
                                    Hoje ({todayBirthdays.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setBirthdayFilter('week')}
                                    className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                                        birthdayFilter === 'week' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-800'
                                    }`}
                                >
                                    7 dias ({upcomingBirthdays.length})
                                </button>
                            </div>
                        </div>

                        <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                            {displayedBirthdays.length === 0 ? (
                                <div className="text-center py-5 text-gray-400 text-xs space-y-1">
                                    <p>
                                        {birthdayFilter === 'today'
                                            ? 'Nenhum aniversariante hoje.'
                                            : 'Nenhum aniversariante nos próximos 7 dias.'}
                                    </p>
                                    {birthdayFilter === 'today' && upcomingBirthdays.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setBirthdayFilter('week')}
                                            className="text-pink-600 hover:text-pink-700 font-semibold underline cursor-pointer"
                                        >
                                            Ver {upcomingBirthdays.length} nos próximos 7 dias
                                        </button>
                                    )}
                                </div>
                            ) : (
                                displayedBirthdays.map(({ patient, isToday, dayMonthLabel, turningAge }) => {
                                    const waUrl = getBirthdayWhatsappUrl(patient);
                                    return (
                                        <div
                                            key={patient.id}
                                            className={`p-3 rounded-xl border flex items-center justify-between gap-2.5 transition-colors ${
                                                isToday
                                                    ? 'bg-pink-50/70 border-pink-200'
                                                    : 'bg-gray-50/70 border-gray-200/80'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/pacientes?patientId=${patient.id}`)}
                                                        className="font-semibold text-sm text-gray-900 hover:text-blue-600 truncate text-left cursor-pointer"
                                                        title={patient.name}
                                                    >
                                                        {patient.name}
                                                    </button>
                                                    <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold shrink-0 ${
                                                        isToday ? 'bg-pink-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
                                                    }`}>
                                                        {isToday ? 'Hoje' : dayMonthLabel}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-gray-500 mt-0.5 truncate">
                                                    {turningAge ? `${turningAge} anos` : 'Aniversário'}
                                                    {patient.phone ? ` • ${patient.phone}` : ' • Sem telefone'}
                                                </p>
                                            </div>

                                            {waUrl ? (
                                                <a
                                                    href={waUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 shadow-2xs transition-colors shrink-0"
                                                    title={`Enviar parabéns para ${patient.name} no WhatsApp`}
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5" />
                                                    <span>Parabéns</span>
                                                </a>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => navigate(`/pacientes?patientId=${patient.id}`)}
                                                    className="px-2 py-1 text-[10px] font-semibold text-gray-500 hover:text-blue-600 bg-white border border-gray-200 rounded-lg shrink-0 cursor-pointer"
                                                    title="Abrir ficha para cadastrar telefone"
                                                >
                                                    Add tel.
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Admin Announcements Card */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <Megaphone className="h-5 w-5 text-orange-500" />
                            Mural de Avisos
                        </h3>
                        <div className="space-y-3">
                            {announcements.filter(a => a.targetRole !== 'professional').length > 0 ? (
                                announcements.filter(a => a.targetRole !== 'professional').map(ann => (
                                    <div key={ann.id} className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                                        <p className="font-bold text-sm text-gray-900 mb-1">{ann.title}</p>
                                        <p className="text-xs text-gray-600 leading-relaxed">{ann.message}</p>
                                    </div>
                                ))
                            ) : (
                                <p className="text-sm text-gray-400 text-center py-4">Nenhum aviso.</p>
                            )}
                        </div>
                    </div>

                    {/* Próximas Sessões */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <Clock className="h-5 w-5 text-blue-600" />
                            Próximas Sessões
                        </h3>
                        <div className="space-y-3">
                            {upcomingSessions.length === 0 ? (
                                <p className="text-sm text-gray-400 text-center py-4">Nenhuma sessão próxima</p>
                            ) : (
                                upcomingSessions.map(session => {
                                    const patient = patientsById.get(session.patientId);
                                    const prof = professionalsById.get(session.professionalId);
                                    return (
                                        <div
                                            key={session.id}
                                            onClick={() => patient ? navigate(`/pacientes?patientId=${patient.id}`) : navigate('/agenda')}
                                            className="flex items-start gap-3 text-sm p-2 rounded hover:bg-gray-50 cursor-pointer transition-colors"
                                        >
                                            <div
                                                className="w-2.5 h-2.5 mt-1.5 rounded-full flex-shrink-0"
                                                style={{ backgroundColor: prof?.color || '#3B82F6' }}
                                            />
                                            <div className="min-w-0">
                                                <p className="font-medium text-gray-900">{(session.time || '').substring(0, 5)}</p>
                                                <p className="text-gray-700 font-medium truncate">{patient?.name || 'Paciente não encontrado'}</p>
                                                <p className="text-gray-500 text-xs truncate">
                                                    {session.type}{prof ? ` • ${prof.name}` : ''}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Planos para Renovar / Reposição */}
                    <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
                        <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
                            <AlertCircle className="h-5 w-5 text-orange-600" />
                            Renovação &amp; Saldo de Planos
                        </h3>
                        <div className="space-y-3">
                            {expiringPlans.length === 0 ? (
                                <p className="text-sm text-gray-400 text-center py-4">Nenhum plano pendente de renovação</p>
                            ) : (
                                expiringPlans.map(({ patient, renewal }) => {
                                    const isNeedsRenewal = renewal.state === 'needs_renewal';
                                    const isExtendedBalance = renewal.state === 'extended_balance';

                                    return (
                                        <div key={patient.id} className={`p-3 rounded-lg border ${
                                            isNeedsRenewal ? 'bg-red-50 border-red-200' :
                                            isExtendedBalance ? 'bg-blue-50 border-blue-200' :
                                            'bg-yellow-50 border-yellow-200'
                                            }`}>
                                            <div className="flex items-center justify-between gap-2">
                                                <p className="font-medium text-sm text-gray-900">{patient.name}</p>
                                                <span className="text-[11px] font-bold text-gray-700">{renewal.remainingSessions} restantes</span>
                                            </div>
                                            <p className="text-xs text-gray-600">{patient.plan!.name}</p>
                                            <p className={`text-xs mt-1 font-semibold ${
                                                isNeedsRenewal ? 'text-red-600' :
                                                isExtendedBalance ? 'text-blue-700' :
                                                'text-yellow-700'
                                                }`}>
                                                {renewal.label}
                                            </p>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

const QuickStatCard = ({ title, value, subtitle, icon, color }: any) => {
    const bgColors: any = {
        blue: 'bg-blue-50',
        green: 'bg-green-50',
        purple: 'bg-purple-50',
        orange: 'bg-orange-50',
    };

    return (
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
            <div className={`p-2 rounded-lg ${bgColors[color]} w-fit mb-3`}>
                {icon}
            </div>
            <p className="text-sm font-medium text-gray-500">{title}</p>
            <h3 className="text-2xl font-bold text-gray-900 mt-1">{value}</h3>
            <p className="text-xs text-gray-400 mt-1">{subtitle}</p>
        </div>
    );
};

const StatusBadge = ({ status }: { status: string }) => {
    const styles: any = {
        'Agendada': 'bg-gray-100 text-gray-700',
        'Confirmada': 'bg-blue-100 text-blue-700',
        'Realizada': 'bg-green-100 text-green-700',
        'Cancelada': 'bg-red-100 text-red-700',
        'Falta': 'bg-orange-100 text-orange-700',
    };

    return (
        <span className={`text-xs font-semibold px-2 py-1 rounded-full ${styles[status] || styles['Agendada']}`}>
            {status}
        </span>
    );
};

export default SecretaryDashboard;
