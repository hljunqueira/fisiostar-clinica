import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, ChevronDown, X, Sparkles, Check } from 'lucide-react';
import { PlanTemplate, Specialty } from '../src/types';

export interface PlanTemplateComboboxProps {
    templates: PlanTemplate[];
    specialties?: Specialty[];
    value?: string;
    onSelect: (templateId: string, template?: PlanTemplate) => void;
    unitId?: string | null;
    placeholder?: string;
    allowCustomOption?: boolean;
    customOptionLabel?: string;
    emptySelectionLabel?: string;
    className?: string;
    resetAfterSelect?: boolean;
}

const normalizeText = (value?: string | null): string =>
    (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

const parseNumericToken = (token: string): number | null => {
    const cleaned = token
        .replace(/r\$/gi, '')
        .replace(/[^\d.,]/g, '')
        .trim();
    if (!cleaned || !/\d/.test(cleaned)) return null;
    // Handle BR format like 1.530,00 or 190,00 or 190.00 or 190
    if (cleaned.includes(',') && cleaned.includes('.')) {
        const normalized = cleaned.replace(/\./g, '').replace(',', '.');
        const num = Number(normalized);
        return Number.isFinite(num) ? num : null;
    }
    if (cleaned.includes(',')) {
        const num = Number(cleaned.replace(',', '.'));
        return Number.isFinite(num) ? num : null;
    }
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
};

export function filterAndScorePlanTemplates(
    templates: PlanTemplate[],
    rawQuery: string,
    specialtyNameById?: Map<string, string>
): PlanTemplate[] {
    const query = normalizeText(rawQuery).replace(/r\$\s*/g, '');
    if (!query) {
        return [...templates].sort((a, b) => a.name.localeCompare(b.name));
    }

    const tokens = query.split(/\s+/).filter(Boolean);

    const scored: { template: PlanTemplate; score: number }[] = [];

    for (const tmpl of templates) {
        const priceNum = Number(tmpl.price || 0);
        const priceFixedDot = priceNum.toFixed(2); // "190.00"
        const priceFixedComma = priceFixedDot.replace('.', ','); // "190,00"
        const priceBr = priceNum.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // "1.530,00"
        const priceInt = String(Math.round(priceNum)); // "190"
        const sessionsStr = String(tmpl.sessions || 0);
        const specName = tmpl.specialtyId && specialtyNameById ? (specialtyNameById.get(tmpl.specialtyId) || '') : '';
        const comboText = Array.isArray(tmpl.modalityQuotas)
            ? tmpl.modalityQuotas.map(q => q.modality).join(' ')
            : '';

        const textHaystack = normalizeText(`${tmpl.name} ${specName} ${comboText} ${sessionsStr} ${sessionsStr}x ${sessionsStr} sessoes`);
        const priceHaystack = `${priceFixedDot} ${priceFixedComma} ${priceBr} ${priceInt}`.toLowerCase();

        let matchedAll = true;
        let score = 0;

        for (const token of tokens) {
            const numVal = parseNumericToken(token);
            const isPurePriceOrNum = /^[\d.,]+$/.test(token.replace(/r\$/gi, ''));

            if (isPurePriceOrNum && numVal !== null) {
                const hasDecimal = /[.,]\d{1,2}$/.test(token);
                if (Math.abs(priceNum - numVal) < 0.005) {
                    score += 100; // Exact price match (e.g., 190 === 190.00)
                } else if (hasDecimal) {
                    matchedAll = false;
                    break;
                } else if (priceInt.startsWith(token.replace(/[.,].*$/, '')) || priceFixedComma.startsWith(token) || priceFixedDot.startsWith(token)) {
                    score += 50; // Price prefix match
                } else if (priceHaystack.includes(token)) {
                    score += 25; // Substring in price
                } else if (sessionsStr === token) {
                    score += 40; // Exact sessions count match (e.g., 48)
                } else if (textHaystack.includes(token)) {
                    score += 15; // Number in plan name (e.g., 2x, 6 meses, 2026)
                } else {
                    matchedAll = false;
                    break;
                }
            } else {
                const tokenNoComma = token.replace(',', '.');
                if (textHaystack.includes(token)) {
                    score += normalizeText(tmpl.name).startsWith(token) ? 35 : 20;
                } else if (priceHaystack.includes(token) || priceHaystack.includes(tokenNoComma)) {
                    score += 20;
                } else {
                    matchedAll = false;
                    break;
                }
            }
        }

        if (matchedAll) {
            scored.push({ template: tmpl, score });
        }
    }

    return scored
        .sort((a, b) => b.score - a.score || a.template.name.localeCompare(b.template.name))
        .map(item => item.template);
}

export const PlanTemplateCombobox: React.FC<PlanTemplateComboboxProps> = ({
    templates,
    specialties = [],
    value = '',
    onSelect,
    unitId,
    placeholder = 'Buscar plano por nome ou valor (ex.: 190, natacao 190)...',
    allowCustomOption = false,
    customOptionLabel = 'Plano Personalizado / Outro',
    className = '',
    resetAfterSelect = false
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchText, setSearchText] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const specialtyNameById = useMemo(() => {
        const map = new Map<string, string>();
        specialties.forEach(s => map.set(s.id, s.name));
        return map;
    }, [specialties]);

    const eligibleTemplates = useMemo(() => {
        return templates.filter(t => {
            if (t.active === false) return false;
            if (unitId && unitId !== 'ALL' && t.unitId && t.unitId !== unitId) return false;
            return true;
        });
    }, [templates, unitId]);

    const selectedTemplate = useMemo(() => {
        if (!value || value === 'custom') return null;
        return templates.find(t => t.id === value) || null;
    }, [templates, value]);

    const filteredTemplates = useMemo(() => {
        return filterAndScorePlanTemplates(eligibleTemplates, searchText, specialtyNameById);
    }, [eligibleTemplates, searchText, specialtyNameById]);

    const hasSearchQuery = searchText.trim().length > 0;

    // When searching, show flat score-ranked list (so exact price matches like R$ 190 appear right at the top).
    // When empty search and specialties exist, group by specialty alphabetically.
    const groupedView = useMemo(() => {
        if (hasSearchQuery || specialties.length === 0) {
            return null;
        }
        const map = new Map<string, PlanTemplate[]>();
        filteredTemplates.forEach(t => {
            const label = t.specialtyId ? (specialtyNameById.get(t.specialtyId) || 'Outros Planos') : 'Outros Planos';
            if (!map.has(label)) map.set(label, []);
            map.get(label)!.push(t);
        });
        return Array.from(map.entries())
            .map(([label, items]) => ({
                label,
                items: [...items].sort((a, b) => a.name.localeCompare(b.name))
            }))
            .sort((a, b) => a.label.localeCompare(b.label));
    }, [hasSearchQuery, specialties.length, filteredTemplates, specialtyNameById]);

    const flatOptions = useMemo(() => {
        if (groupedView) {
            return groupedView.flatMap(g => g.items);
        }
        return filteredTemplates;
    }, [groupedView, filteredTemplates]);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [searchText, isOpen]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleChooseTemplate = (tmpl: PlanTemplate) => {
        onSelect(tmpl.id, tmpl);
        setSearchText('');
        setIsOpen(false);
    };

    const handleChooseCustom = () => {
        onSelect('custom', undefined);
        setSearchText('');
        setIsOpen(false);
    };

    const handleClear = (e: React.MouseEvent) => {
        e.stopPropagation();
        setSearchText('');
        if (!resetAfterSelect) {
            onSelect('', undefined);
        }
        inputRef.current?.focus();
        setIsOpen(true);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (!isOpen && (e.key === 'ArrowDown' || e.key === 'Enter')) {
            setIsOpen(true);
            return;
        }
        if (e.key === 'Escape') {
            setIsOpen(false);
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex(prev => Math.min(flatOptions.length - 1, prev + 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex(prev => Math.max(0, prev - 1));
        } else if (e.key === 'Enter' && isOpen) {
            e.preventDefault();
            const chosen = flatOptions[highlightedIndex];
            if (chosen) {
                handleChooseTemplate(chosen);
            }
        }
    };

    const displayValue = isOpen
        ? searchText
        : resetAfterSelect
            ? ''
            : value === 'custom'
                ? customOptionLabel
                : selectedTemplate
                    ? `${selectedTemplate.name} — ${selectedTemplate.sessions}x (R$ ${Number(selectedTemplate.price || 0).toFixed(2)})`
                    : '';

    const renderOptionRow = (tmpl: PlanTemplate, flatIdx: number) => {
        const isSelected = value === tmpl.id;
        const isHighlighted = highlightedIndex === flatIdx;
        const specName = tmpl.specialtyId ? specialtyNameById.get(tmpl.specialtyId) : undefined;
        return (
            <button
                key={tmpl.id}
                type="button"
                onMouseEnter={() => setHighlightedIndex(flatIdx)}
                onMouseDown={(e) => {
                    e.preventDefault();
                    handleChooseTemplate(tmpl);
                }}
                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isHighlighted
                        ? 'bg-blue-50 text-blue-900'
                        : isSelected
                            ? 'bg-slate-50 text-slate-900'
                            : 'text-slate-800 hover:bg-slate-50'
                }`}
            >
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                        {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                        <span className="text-xs font-semibold truncate">{tmpl.name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-slate-500">
                        <span>{tmpl.sessions} {tmpl.sessions === 1 ? 'sessão' : 'sessões'}</span>
                        {hasSearchQuery && specName && (
                            <>
                                <span>•</span>
                                <span className="text-blue-600 font-medium">{specName}</span>
                            </>
                        )}
                    </div>
                </div>
                <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md shrink-0">
                    R$ {Number(tmpl.price || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
            </button>
        );
    };

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                    ref={inputRef}
                    type="text"
                    value={displayValue}
                    placeholder={placeholder}
                    onFocus={() => {
                        setIsOpen(true);
                        setSearchText('');
                    }}
                    onChange={(e) => {
                        setSearchText(e.target.value);
                        if (!isOpen) setIsOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    className="w-full pl-8 pr-14 py-2.5 bg-slate-50 focus:bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                />
                <div className="absolute right-2 flex items-center gap-0.5">
                    {(displayValue || searchText) && (
                        <button
                            type="button"
                            onMouseDown={handleClear}
                            className="p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200/60 cursor-pointer"
                            title="Limpar seleção"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        tabIndex={-1}
                        onMouseDown={(e) => {
                            e.preventDefault();
                            if (isOpen) {
                                setIsOpen(false);
                            } else {
                                setIsOpen(true);
                                inputRef.current?.focus();
                            }
                        }}
                        className="p-1 text-slate-400 hover:text-slate-600 rounded-md cursor-pointer"
                        aria-label="Abrir lista de planos"
                    >
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                </div>
            </div>

            {isOpen && (
                <div className="absolute z-[90] left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {allowCustomOption && !hasSearchQuery && (
                        <button
                            type="button"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                handleChooseCustom();
                            }}
                            className="w-full px-3 py-2 text-left text-xs font-bold text-blue-700 bg-blue-50/40 hover:bg-blue-50 flex items-center gap-1.5 cursor-pointer"
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{customOptionLabel}</span>
                        </button>
                    )}

                    {flatOptions.length === 0 ? (
                        <div className="px-4 py-5 text-center text-xs text-slate-400 space-y-1">
                            <p className="font-semibold text-slate-600">Nenhum plano encontrado para &ldquo;{searchText}&rdquo;</p>
                            <p className="text-[11px]">Tente buscar só pelo valor (ex.: 190) ou pela modalidade (ex.: pilates).</p>
                            {allowCustomOption && (
                                <button
                                    type="button"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleChooseCustom();
                                    }}
                                    className="mt-1 inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-bold underline cursor-pointer"
                                >
                                    Usar {customOptionLabel}
                                </button>
                            )}
                        </div>
                    ) : groupedView ? (
                        (() => {
                            let runningIdx = 0;
                            return groupedView.map(group => (
                                <div key={group.label}>
                                    <div className="px-3 py-1.5 bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500 sticky top-0 border-b border-slate-100">
                                        {group.label} ({group.items.length})
                                    </div>
                                    <div className="divide-y divide-slate-100/70">
                                        {group.items.map(tmpl => {
                                            const idx = runningIdx++;
                                            return renderOptionRow(tmpl, idx);
                                        })}
                                    </div>
                                </div>
                            ));
                        })()
                    ) : (
                        <div className="divide-y divide-slate-100/70">
                            {flatOptions.map((tmpl, idx) => renderOptionRow(tmpl, idx))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
