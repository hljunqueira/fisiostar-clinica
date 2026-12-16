import React, { useState, useRef } from 'react';
import {
    FileText, UploadCloud, Trash2, ExternalLink, Calendar,
    Clock, ShieldCheck, AlertCircle, X, Check, Paperclip, Eye
} from 'lucide-react';
import { Patient, PatientDocument, PatientDocumentCategory } from '../types';
import { patientDocumentsApi, patientPlansApi } from '../src/services/api';
import { storageApi } from '../src/services/storage-api';
import { addDaysToIso, formatIsoToBr, getLocalTodayIso } from '../src/utils/planCalculations';
import toast from 'react-hot-toast';

export const PATIENT_DOCUMENT_CATEGORY_META: Record<
    PatientDocumentCategory,
    { label: string; shortLabel: string; badgeClass: string }
> = {
    aptidao_fisica: {
        label: 'Atestado de Aptidão (Hidroginástica / Pilates)',
        shortLabel: 'Aptidão Física',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
    },
    afastamento_doenca: {
        label: 'Atestado Médico (Doença / Afastamento)',
        shortLabel: 'Afastamento / Doença',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
    },
    pos_cirurgia: {
        label: 'Atestado Pós-Cirurgia / Liberação Médica',
        shortLabel: 'Pós-Cirurgia',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200'
    },
    laudo_exame: {
        label: 'Laudo / Exame de Imagem',
        shortLabel: 'Laudo / Exame',
        badgeClass: 'bg-blue-50 text-blue-700 border-blue-200'
    },
    outro: {
        label: 'Outro Documento',
        shortLabel: 'Documento',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
    }
};

interface PatientDocumentsSectionProps {
    patient: Patient;
    documents: PatientDocument[];
    activePlanRow?: any | null;
    uploadedByName?: string;
    onDocumentAdded: (doc: PatientDocument) => void;
    onDocumentDeleted: (id: string) => void;
    onPlanExtended?: (newExpiresAt: string) => Promise<void>;
    onRequestConfirm?: (config: {
        title: string;
        description: string;
        confirmLabel?: string;
        variant?: 'danger' | 'warning' | 'info';
        onConfirm: () => void;
    }) => void;
}

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export const PatientDocumentsSection: React.FC<PatientDocumentsSectionProps> = ({
    patient,
    documents,
    activePlanRow,
    uploadedByName,
    onDocumentAdded,
    onDocumentDeleted,
    onPlanExtended,
    onRequestConfirm
}) => {
    const [categoryFilter, setCategoryFilter] = useState<'all' | PatientDocumentCategory>('all');
    const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
    const [category, setCategory] = useState<PatientDocumentCategory>('aptidao_fisica');
    const [title, setTitle] = useState('');
    const [notes, setNotes] = useState('');
    const [documentDate, setDocumentDate] = useState<string>(() => getLocalTodayIso());
    const [validUntil, setValidUntil] = useState<string>('');
    const [daysOffStr, setDaysOffStr] = useState<string>('');
    const [extendActivePlan, setExtendActivePlan] = useState<boolean>(true);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [openingId, setOpeningId] = useState<string | null>(null);
    const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const todayIso = getLocalTodayIso();
    const parsedDaysOff = Math.max(0, parseInt(daysOffStr, 10) || 0);
    const canExtendPlan = Boolean(
        activePlanRow?.id &&
        Number(activePlanRow?.remaining_sessions ?? patient.plan?.remainingSessions ?? 0) > 0 &&
        parsedDaysOff > 0
    );

    const filteredDocs = categoryFilter === 'all'
        ? documents
        : documents.filter(d => d.category === categoryFilter);

    const resetForm = () => {
        setCategory('aptidao_fisica');
        setTitle('');
        setNotes('');
        setDocumentDate(getLocalTodayIso());
        setValidUntil('');
        setDaysOffStr('');
        setExtendActivePlan(true);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleFileSelect = (file?: File | null) => {
        if (!file) return;
        if (file.size > MAX_FILE_SIZE_BYTES) {
            toast.error('Arquivo muito grande. Limite máximo: 10 MB.');
            return;
        }
        setSelectedFile(file);
        if (!title.trim()) {
            const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
            if (baseName) setTitle(baseName);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedFile) {
            toast.error('Selecione uma foto ou PDF do atestado/documento.');
            return;
        }
        if (!title.trim()) {
            toast.error('Informe um título para o documento.');
            return;
        }

        setUploading(true);
        try {
            const { filePath, publicUrl } = await storageApi.uploadPatientDocument(selectedFile, patient.id);
            const created = await patientDocumentsApi.create({
                patientId: patient.id,
                category,
                title: title.trim(),
                notes: notes.trim() || undefined,
                documentDate: documentDate || getLocalTodayIso(),
                validUntil: validUntil || null,
                daysOff: parsedDaysOff > 0 ? parsedDaysOff : null,
                filePath,
                fileUrl: publicUrl,
                fileName: selectedFile.name,
                fileType: selectedFile.type || undefined,
                fileSize: selectedFile.size,
                uploadedBy: uploadedByName || undefined
            });

            onDocumentAdded(created);

            // Se solicitado, prorroga a data prevista de validade do plano ativo pelos dias do atestado
            if (canExtendPlan && extendActivePlan && activePlanRow?.id) {
                const currentBase = activePlanRow.expires_at
                    ? String(activePlanRow.expires_at).split('T')[0]
                    : getLocalTodayIso();
                const effectiveBase = currentBase < todayIso ? todayIso : currentBase;
                const nextExpiresAt = addDaysToIso(effectiveBase, parsedDaysOff);
                await patientPlansApi.update(activePlanRow.id, { expiresAt: nextExpiresAt });
                if (onPlanExtended) {
                    await onPlanExtended(nextExpiresAt);
                }
                toast.success(`Atestado anexado e validade do plano prorrogada em +${parsedDaysOff} dias (até ${formatIsoToBr(nextExpiresAt)})!`);
            } else {
                toast.success('Atestado / documento anexado com sucesso!');
            }

            resetForm();
            setIsUploadModalOpen(false);
        } catch (err: any) {
            console.error('Erro ao anexar documento:', err);
            toast.error(err?.message || 'Erro ao enviar arquivo. Verifique sua conexão e tente novamente.');
        } finally {
            setUploading(false);
        }
    };

    const handleOpenDocument = async (doc: PatientDocument) => {
        setOpeningId(doc.id);
        try {
            const url = await storageApi.getSignedDocumentUrl(doc.filePath);
            const isImg = (doc.fileType || '').startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(doc.fileName);
            if (isImg) {
                setPreviewImage({ url, title: doc.title });
            } else {
                window.open(url, '_blank', 'noopener,noreferrer');
            }
        } catch (err) {
            console.error('Erro ao abrir documento:', err);
            toast.error('Não foi possível abrir o arquivo.');
        } finally {
            setOpeningId(null);
        }
    };

    const handleDeleteDocument = (doc: PatientDocument) => {
        const execute = async () => {
            try {
                await patientDocumentsApi.delete(doc.id);
                await storageApi.deleteFile('documents', doc.filePath);
                onDocumentDeleted(doc.id);
                toast.success('Anexo removido com sucesso.');
            } catch (err) {
                console.error('Erro ao excluir documento:', err);
                toast.error('Erro ao excluir anexo.');
            }
        };

        if (onRequestConfirm) {
            onRequestConfirm({
                title: 'Excluir Atestado / Anexo',
                description: `Deseja remover definitivamente "${doc.title}" (${doc.fileName})?`,
                confirmLabel: 'Sim, Excluir',
                variant: 'danger',
                onConfirm: execute
            });
        } else if (window.confirm(`Remover "${doc.title}" definitivamente?`)) {
            execute();
        }
    };

    return (
        <div className="space-y-4">
            {/* Header & Botão Anexar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                <div>
                    <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                        <Paperclip className="w-4 h-4 text-blue-600" />
                        Atestados, Laudos &amp; Anexos ({documents.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Atestados de aptidão (hidroginástica/pilates), afastamento por doença, pós-cirurgia e exames (PDF ou foto).
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        resetForm();
                        setIsUploadModalOpen(true);
                    }}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center gap-1.5 shadow-xs shrink-0"
                >
                    <UploadCloud className="w-4 h-4" />
                    <span>+ Anexar Atestado / Exame</span>
                </button>
            </div>

            {/* Filtros por categoria */}
            {documents.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setCategoryFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                            categoryFilter === 'all'
                                ? 'bg-slate-800 text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        Todos ({documents.length})
                    </button>
                    {(Object.keys(PATIENT_DOCUMENT_CATEGORY_META) as PatientDocumentCategory[]).map(cat => {
                        const count = documents.filter(d => d.category === cat).length;
                        if (count === 0) return null;
                        return (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setCategoryFilter(cat)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                                    categoryFilter === cat
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                {PATIENT_DOCUMENT_CATEGORY_META[cat].shortLabel} ({count})
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Lista de Atestados / Anexos */}
            {filteredDocs.length === 0 ? (
                <div className="p-8 bg-white rounded-xl border border-dashed border-slate-200 text-center space-y-2">
                    <UploadCloud className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-500">
                        Nenhum atestado ou anexo registrado para este paciente.
                    </p>
                    <p className="text-[11px] text-slate-400">
                        Anexe atestados de hidroginástica, doença ou cirurgia em PDF ou foto pelo celular.
                    </p>
                </div>
            ) : (
                <div className="space-y-2.5">
                    {filteredDocs.map(doc => {
                        const meta = PATIENT_DOCUMENT_CATEGORY_META[doc.category] || PATIENT_DOCUMENT_CATEGORY_META.outro;
                        const isExpiredValid = Boolean(doc.validUntil && doc.validUntil < todayIso);
                        const sizeKb = doc.fileSize ? `${Math.max(1, Math.round(doc.fileSize / 1024))} KB` : '';

                        return (
                            <div
                                key={doc.id}
                                className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-blue-300 transition-colors"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${meta.badgeClass}`}>
                                            {meta.shortLabel}
                                        </span>
                                        <span className="text-[11px] font-semibold text-slate-500 inline-flex items-center gap-1">
                                            <Calendar className="w-3 h-3" />
                                            {formatIsoToBr(doc.documentDate)}
                                        </span>
                                        {doc.daysOff && doc.daysOff > 0 && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {doc.daysOff} {doc.daysOff === 1 ? 'dia' : 'dias'} de afastamento
                                            </span>
                                        )}
                                        {doc.validUntil && (
                                            <span
                                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md border inline-flex items-center gap-1 ${
                                                    isExpiredValid
                                                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                }`}
                                            >
                                                {isExpiredValid ? (
                                                    <>
                                                        <AlertCircle className="w-3 h-3" />
                                                        Vencido em {formatIsoToBr(doc.validUntil)}
                                                    </>
                                                ) : (
                                                    <>
                                                        <ShieldCheck className="w-3 h-3" />
                                                        Válido até {formatIsoToBr(doc.validUntil)}
                                                    </>
                                                )}
                                            </span>
                                        )}
                                    </div>
                                    <p className="font-bold text-sm text-slate-900 truncate">{doc.title}</p>
                                    {doc.notes && (
                                        <p className="text-xs text-slate-600 whitespace-pre-wrap">{doc.notes}</p>
                                    )}
                                    <p className="text-[11px] text-slate-400 truncate">
                                        {doc.fileName}{sizeKb ? ` • ${sizeKb}` : ''}{doc.uploadedBy ? ` • Por ${doc.uploadedBy}` : ''}
                                    </p>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    <button
                                        type="button"
                                        disabled={openingId === doc.id}
                                        onClick={() => handleOpenDocument(doc)}
                                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                        <span>{openingId === doc.id ? 'Abrindo...' : 'Ver Anexo'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleDeleteDocument(doc)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                        title="Excluir anexo"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Modal: Upload de Atestado / Exame */}
            {isUploadModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-fadeIn">
                    <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                            <div>
                                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                                    <UploadCloud className="w-4 h-4 text-emerald-600" />
                                    Anexar Atestado / Laudo / Exame
                                </h3>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Paciente: <strong className="text-slate-800">{patient.name}</strong>
                                </p>
                            </div>
                            <button
                                type="button"
                                disabled={uploading}
                                onClick={() => setIsUploadModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600 p-1.5 hover:bg-slate-100 rounded-lg cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                    Categoria *
                                </label>
                                <select
                                    value={category}
                                    onChange={(e) => setCategory(e.target.value as PatientDocumentCategory)}
                                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                                >
                                    {(Object.keys(PATIENT_DOCUMENT_CATEGORY_META) as PatientDocumentCategory[]).map(cat => (
                                        <option key={cat} value={cat}>
                                            {PATIENT_DOCUMENT_CATEGORY_META[cat].label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                    Título / Identificação *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Ex: Atestado Hidroginástica 2026, Atestado Cirurgia Joelho..."
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Data do Atestado *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={documentDate}
                                        onChange={(e) => setDocumentDate(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Validade / Retorno (opc.)
                                    </label>
                                    <input
                                        type="date"
                                        value={validUntil}
                                        onChange={(e) => setValidUntil(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                        Dias Afastamento (opc.)
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        placeholder="0"
                                        value={daysOffStr}
                                        onChange={(e) => setDaysOffStr(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            {canExtendPlan && (
                                <label className="flex items-start gap-2.5 p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl cursor-pointer text-xs text-emerald-900">
                                    <input
                                        type="checkbox"
                                        checked={extendActivePlan}
                                        onChange={(e) => setExtendActivePlan(e.target.checked)}
                                        className="w-4 h-4 mt-0.5 rounded text-emerald-600 cursor-pointer"
                                    />
                                    <span>
                                        <strong>Prorrogar validade do plano ativo em +{parsedDaysOff} {parsedDaysOff === 1 ? 'dia' : 'dias'} automaticamente</strong>
                                        <span className="block text-[11px] text-emerald-700 mt-0.5">
                                            O saldo de sessões continua intacto para reposição após o retorno.
                                        </span>
                                    </span>
                                </label>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                    Arquivo (PDF ou Foto — máx. 10 MB) *
                                </label>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*,.pdf"
                                    onChange={(e) => handleFileSelect(e.target.files?.[0])}
                                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 border border-dashed border-slate-300 rounded-xl p-2.5 bg-slate-50 cursor-pointer"
                                />
                                {selectedFile && (
                                    <p className="text-[11px] text-emerald-700 font-semibold mt-1.5 flex items-center gap-1">
                                        <FileText className="w-3.5 h-3.5" />
                                        {selectedFile.name} ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                                    </p>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                                    Observações (opcional)
                                </label>
                                <textarea
                                    rows={2}
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Ex: Liberado para hidroginástica, restrição de impacto, retorno previsto..."
                                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    disabled={uploading}
                                    onClick={() => setIsUploadModalOpen(false)}
                                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button
                                    type="submit"
                                    disabled={uploading || !selectedFile}
                                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                                >
                                    <Check className="w-4 h-4" />
                                    <span>{uploading ? 'Enviando...' : 'Salvar Anexo'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Modal Lightbox para visualização rápida de foto de atestado */}
            {previewImage && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
                    onClick={() => setPreviewImage(null)}
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-3">
                            <h4 className="font-bold text-sm text-slate-900 truncate">{previewImage.title}</h4>
                            <div className="flex items-center gap-2 shrink-0">
                                <a
                                    href={previewImage.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                                >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Abrir em nova aba</span>
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setPreviewImage(null)}
                                    className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center">
                            <img
                                src={previewImage.url}
                                alt={previewImage.title}
                                className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-sm bg-white"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
