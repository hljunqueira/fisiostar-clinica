import type { Patient } from '../../types';

/**
 * Normaliza texto para busca: minúsculas, sem acentos/diacríticos e espaços colapsados.
 */
export function normalizeSearchText(text?: string | null): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Verifica se um paciente corresponde à busca:
 * - Ignora maiúsculas/minúsculas e acentos
 * - Aceita primeiro nome + sobrenome (pulando nomes do meio) ou palavras em qualquer ordem
 * - Aceita CPF, telefone, fixo ou telefone/CPF do responsável (com ou sem pontuação)
 */
export function matchesPatientSearch(patient: Patient, rawQuery: string): boolean {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return true;

  const normQuery = normalizeSearchText(trimmed);
  const tokens = normQuery.split(' ').filter(Boolean);

  const normName = normalizeSearchText(patient.name);
  const normSocial = normalizeSearchText(patient.socialName);
  const combinedText = normSocial ? `${normName} ${normSocial}` : normName;

  // 1. Todas as palavras digitadas aparecem no nome/nome social em qualquer ordem
  if (tokens.length > 0 && tokens.every((tok) => combinedText.includes(tok))) {
    return true;
  }

  // 2. Busca por dígitos (CPF, celular, fixo, responsável ou dígitos no nome)
  const queryDigits = trimmed.replace(/\D/g, '');
  if (queryDigits.length >= 2) {
    const fields = [
      patient.cpf,
      patient.guardianCpf,
      patient.phone,
      patient.landlinePhone,
      patient.guardianPhone,
      patient.name,
    ];
    for (const f of fields) {
      if (f && f.replace(/\D/g, '').includes(queryDigits)) {
        return true;
      }
    }
  }

  // 3. Busca textual direta em CPF ou telefone formatados
  const lowerRaw = trimmed.toLowerCase();
  if (patient.cpf && patient.cpf.toLowerCase().includes(lowerRaw)) return true;
  if (patient.phone && patient.phone.toLowerCase().includes(lowerRaw)) return true;
  if (patient.landlinePhone && patient.landlinePhone.toLowerCase().includes(lowerRaw)) return true;

  return false;
}

/**
 * Pontuação de relevância para ordenar resultados da busca (menor = mais relevante).
 */
export function scorePatientMatch(patient: Patient, rawQuery: string): number {
  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) return 0;

  const normName = normalizeSearchText(patient.name);
  if (normName.startsWith(normQuery)) return 0;

  const tokens = normQuery.split(' ').filter(Boolean);
  const nameWords = normName.split(' ');
  if (tokens.length > 0 && tokens.every((tok) => nameWords.some((w) => w.startsWith(tok)))) {
    return 1;
  }

  if (normName.includes(normQuery)) return 2;
  return 3;
}
