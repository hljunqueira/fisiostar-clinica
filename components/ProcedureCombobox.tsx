import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Search, ChevronDown, X, Check } from 'lucide-react';

interface ProcedureComboboxProps {
    options: string[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    emptyLabel?: string;
    defaultOption?: { value: string; label: string };
    compact?: boolean;
    className?: string;
}

const normalize = (str?: string | null) =>
    (str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

export const ProcedureCombobox: React.FC<ProcedureComboboxProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Buscar procedimento (ex.: pilates, natacao, fisio)...',
    emptyLabel = 'Sem procedimento definido',
    defaultOption,
    compact = false,
    className = ''
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(0);
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    const allOptions = useMemo(() => {
        const list: { value: string; label: string }[] = [];
        if (defaultOption) {
            list.push(defaultOption);
        }
        list.push({ value: '', label: emptyLabel });
        if (value && value !== defaultOption?.value && !options.includes(value)) {
            list.push({ value, label: value });
        }
        options.forEach(opt => list.push({ value: opt, label: opt }));
        return list;
    }, [options, value, emptyLabel, defaultOption]);

    const filtered = useMemo(() => {
        const q = normalize(query);
        if (!q) return allOptions;
        const tokens = q.split(/\s+/).filter(Boolean);
        return allOptions.filter(opt => {
            const normLabel = normalize(opt.label);
            return tokens.every(t => normLabel.includes(t));
        });
    }, [allOptions, query]);

    useEffect(() => {
        setHighlightedIndex(0);
    }, [query, isOpen]);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedLabel = useMemo(() => {
        if (defaultOption && value === defaultOption.value) return defaultOption.label;
        if (!value) return '';
        return value;
    }, [value, defaultOption]);

    const handleSelect = (val: string) => {
        onChange(val);
        setQuery('');
        setIsOpen(false);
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
            setHighlightedIndex(prev => Math.min(filtered.length - 1, prev + 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex(prev => Math.max(0, prev - 1));
        } else if (e.key === 'Enter' && isOpen) {
            e.preventDefault();
            const item = filtered[highlightedIndex];
            if (item) handleSelect(item.value);
        }
    };

    const displayValue = isOpen ? query : selectedLabel;

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <div className="relative flex items-center">
                {!compact && (
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                )}
                <input
                    ref={inputRef}
                    type="text"
                    value={displayValue}
                    placeholder={isOpen ? placeholder : (selectedLabel || emptyLabel)}
                    onFocus={() => {
                        setIsOpen(true);
                        setQuery('');
                    }}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        if (!isOpen) setIsOpen(true);
                    }}
                    onKeyDown={handleKeyDown}
                    className={
                        compact
                            ? 'w-full pl-2 pr-7 py-1 bg-gray-50 focus:bg-white border border-gray-200 rounded-md text-[11px] font-semibold text-gray-700 placeholder:text-gray-500 outline-none focus:border-blue-500'
                            : 'w-full pl-8 pr-14 py-2 bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 placeholder:text-gray-500 outline-none focus:ring-2 focus:ring-primary transition-all'
                    }
                />
                <div className={`absolute ${compact ? 'right-1' : 'right-2'} flex items-center gap-0.5`}>
                    {!compact && (value || query) && (
                        <button
                            type="button"
                            onMouseDown={(e) => {
                                e.preventDefault();
                                setQuery('');
                                onChange(defaultOption ? defaultOption.value : '');
                                inputRef.current?.focus();
                                setIsOpen(true);
                            }}
                            className="p-1 text-gray-400 hover:text-gray-600 rounded-md hover:bg-gray-200/60 cursor-pointer"
                            title="Limpar procedimento"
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
                        className="p-0.5 text-gray-400 hover:text-gray-600 rounded cursor-pointer"
                        aria-label="Abrir lista de procedimentos"
                    >
                        <ChevronDown className={`${compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                </div>
            </div>

            {isOpen && (
                <div className="absolute z-[95] left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100 min-w-[200px]">
                    {filtered.length === 0 ? (
                        <div className="px-3 py-3 text-center text-xs text-slate-400">
                            Nenhum procedimento para &ldquo;{query}&rdquo;
                        </div>
                    ) : (
                        filtered.map((opt, idx) => {
                            const isSelected = value === opt.value;
                            const isHighlighted = highlightedIndex === idx;
                            return (
                                <button
                                    key={`${opt.value}-${idx}`}
                                    type="button"
                                    onMouseEnter={() => setHighlightedIndex(idx)}
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        handleSelect(opt.value);
                                    }}
                                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                        isHighlighted
                                            ? 'bg-blue-50 text-blue-900 font-semibold'
                                            : isSelected
                                                ? 'bg-slate-50 text-slate-900 font-semibold'
                                                : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    <span className="truncate">{opt.label}</span>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                                </button>
                            );
                        })
                    )}
                </div>
            )}
        </div>
    );
};
