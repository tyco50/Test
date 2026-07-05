import Papa from 'papaparse';
import type { Transaction } from '../types';
import { categorize, normalizeMerchant } from './categorize';
import { newId } from '../db';

export interface ImportResult {
  imported: Transaction[];
  duplicates: number;
  skipped: number; // lignes illisibles (date ou montant invalide)
}

export class ImportError extends Error {}

function normalizeHeader(h: string): string {
  return h
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const DATE_HEADERS = ['date', 'transaction date', 'date de transaction', 'posted date', 'date de la transaction'];
const DESC_HEADERS = ['description', 'merchant', 'marchand', 'details', 'detail', 'name', 'payee', 'transaction'];
const AMOUNT_HEADERS = ['amount', 'montant', 'transaction amount', 'montant de la transaction'];
const DEBIT_HEADERS = ['debit', 'withdrawal', 'retrait', 'sortie'];
const CREDIT_HEADERS = ['credit', 'deposit', 'depot', 'entree'];

function findColumn(headers: string[], candidates: string[]): string | undefined {
  const normalized = headers.map(normalizeHeader);
  // Correspondance exacte d'abord, puis partielle
  for (const cand of candidates) {
    const idx = normalized.indexOf(cand);
    if (idx !== -1) return headers[idx];
  }
  for (const cand of candidates) {
    const idx = normalized.findIndex((h) => h.includes(cand));
    if (idx !== -1) return headers[idx];
  }
  return undefined;
}

/**
 * Convertit un montant texte en nombre.
 * Gère : « 1 234,56 », « -12,34 », « (12.34) », « 45,00 $ », « $1,234.56 ».
 */
export function parseAmount(raw: string): number | null {
  if (!raw) return null;
  let text = raw.replace(/[\s $]/g, '').trim();
  if (!text) return null;

  let negative = false;
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1);
  }
  if (text.startsWith('-')) {
    negative = true;
    text = text.slice(1);
  }

  const hasComma = text.includes(',');
  const hasDot = text.includes('.');
  if (hasComma && hasDot) {
    // Le dernier séparateur est le séparateur décimal
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (hasComma) {
    // Virgule décimale (format fr-CA) sauf si c'est un séparateur de milliers évident
    const parts = text.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      text = text.replace(',', '.');
    } else if (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3) {
      // ambigu (ex. 1,234) — traité comme milliers
      text = text.replace(/,/g, '');
    } else {
      text = text.replace(/,/g, '');
    }
  }

  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  return negative ? -value : value;
}

const MONTHS_EN: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const MONTHS_FR: Record<string, number> = {
  janv: 1, fevr: 2, mars: 3, avr: 4, mai: 5, juin: 6,
  juil: 7, aout: 8, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Convertit une date texte en yyyy-mm-dd. Formats : ISO, dd/mm/yyyy, « 3 mars 2026 », « Mar 3, 2026 ». */
export function parseDate(raw: string): string | null {
  if (!raw) return null;
  const text = raw.trim();

  // ISO : 2026-03-05 ou 2026/03/05 (avec heure optionnelle)
  let m = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return toISO(Number(m[1]), Number(m[2]), Number(m[3]));

  // dd/mm/yyyy ou mm/dd/yyyy — convention canadienne dd/mm en cas d'ambiguïté
  m = text.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (m) {
    let a = Number(m[1]);
    let b = Number(m[2]);
    const y = Number(m[3]);
    if (a > 12 && b <= 12) return toISO(y, b, a); // clairement dd/mm
    if (b > 12 && a <= 12) return toISO(y, a, b); // clairement mm/dd
    return toISO(y, b, a); // ambigu : dd/mm (convention fr-CA)
  }

  // « 3 mars 2026 » / « Mar 3, 2026 »
  m = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .match(/^(?:(\d{1,2})\s+)?([a-z]{3,5})\.?\s+(\d{1,2})?,?\s*(\d{4})$/);
  if (m) {
    const day = Number(m[1] ?? m[3]);
    const monthName = m[2].slice(0, 4);
    const month =
      MONTHS_FR[monthName] ?? MONTHS_FR[monthName.slice(0, 3)] ??
      MONTHS_EN[monthName.slice(0, 3)];
    if (month && day) return toISO(Number(m[4]), month, day);
  }

  return null;
}

function toISO(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function makeImportKey(date: string, description: string, amount: number): string {
  return `${date}|${normalizeMerchant(description)}|${amount.toFixed(2)}`;
}

/**
 * Analyse un relevé CSV KOHO (ou similaire) : détection flexible des colonnes,
 * montants signés ou colonnes débit/crédit, déduplication par clé
 * date + description + montant.
 */
export function parseKohoCSV(csvText: string, existingKeys: Set<string>): ImportResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });

  if (!parsed.data.length) {
    throw new ImportError('Le fichier semble vide ou n’est pas un CSV valide.');
  }

  const headers = parsed.meta.fields ?? [];
  const dateCol = findColumn(headers, DATE_HEADERS);
  const descCol = findColumn(headers, DESC_HEADERS);
  const amountCol = findColumn(headers, AMOUNT_HEADERS);
  const debitCol = findColumn(headers, DEBIT_HEADERS);
  const creditCol = findColumn(headers, CREDIT_HEADERS);

  if (!dateCol) {
    throw new ImportError(
      `Impossible de trouver la colonne de date. Colonnes trouvées : ${headers.join(', ')}`,
    );
  }
  if (!amountCol && !debitCol && !creditCol) {
    throw new ImportError(
      `Impossible de trouver la colonne de montant (amount, montant, debit ou credit). Colonnes trouvées : ${headers.join(', ')}`,
    );
  }

  const imported: Transaction[] = [];
  const seenInFile = new Set<string>();
  let duplicates = 0;
  let skipped = 0;

  for (const row of parsed.data) {
    const date = parseDate(row[dateCol] ?? '');
    const description = (descCol ? row[descCol] : '')?.trim() || 'Sans description';

    let signed: number | null = null;
    if (amountCol) {
      signed = parseAmount(row[amountCol] ?? '');
    }
    if (signed === null || signed === 0) {
      const debit = debitCol ? parseAmount(row[debitCol] ?? '') : null;
      const credit = creditCol ? parseAmount(row[creditCol] ?? '') : null;
      if (debit && debit !== 0) signed = -Math.abs(debit);
      else if (credit && credit !== 0) signed = Math.abs(credit);
    }

    if (!date || signed === null || signed === 0) {
      skipped++;
      continue;
    }

    const key = makeImportKey(date, description, signed);
    if (existingKeys.has(key) || seenInFile.has(key)) {
      duplicates++;
      continue;
    }
    seenInFile.add(key);

    const isExpense = signed < 0;
    imported.push({
      id: newId(),
      type: isExpense ? 'depense' : 'revenu',
      amount: Math.abs(signed),
      category: isExpense ? categorize(description) : 'revenu',
      note: description,
      date,
      importKey: key,
      createdAt: Date.now(),
    });
  }

  if (!imported.length && !duplicates) {
    throw new ImportError(
      'Aucune transaction lisible dans ce fichier. Vérifie que c’est bien le relevé CSV exporté de KOHO.',
    );
  }

  return { imported, duplicates, skipped };
}
