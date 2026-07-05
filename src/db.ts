import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Settings, Transaction } from './types';
import { DEFAULT_SETTINGS } from './types';

interface BudgetDB extends DBSchema {
  transactions: {
    key: string;
    value: Transaction;
    indexes: { 'by-date': string; 'by-importKey': string };
  };
  settings: {
    key: string;
    value: Settings;
  };
}

let dbPromise: Promise<IDBPDatabase<BudgetDB>> | null = null;

function getDB(): Promise<IDBPDatabase<BudgetDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BudgetDB>('mon-budget', 1, {
      upgrade(db) {
        const txStore = db.createObjectStore('transactions', { keyPath: 'id' });
        txStore.createIndex('by-date', 'date');
        txStore.createIndex('by-importKey', 'importKey');
        db.createObjectStore('settings');
      },
    });
  }
  return dbPromise;
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDB();
  const stored = await db.get('settings', 'main');
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveSettings(settings: Settings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings, 'main');
}

export async function loadTransactions(): Promise<Transaction[]> {
  const db = await getDB();
  const all = await db.getAll('transactions');
  all.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.createdAt - a.createdAt));
  return all;
}

export async function putTransaction(tx: Transaction): Promise<void> {
  const db = await getDB();
  await db.put('transactions', tx);
}

export async function putTransactions(txs: Transaction[]): Promise<void> {
  const db = await getDB();
  const t = db.transaction('transactions', 'readwrite');
  await Promise.all([...txs.map((tx) => t.store.put(tx)), t.done]);
}

export async function deleteTransaction(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('transactions', id);
}

export async function existingImportKeys(): Promise<Set<string>> {
  const db = await getDB();
  const keys = new Set<string>();
  let cursor = await db.transaction('transactions').store.openCursor();
  while (cursor) {
    if (cursor.value.importKey) keys.add(cursor.value.importKey);
    cursor = await cursor.continue();
  }
  return keys;
}

export async function clearAll(): Promise<void> {
  const db = await getDB();
  await db.clear('transactions');
  await db.clear('settings');
}

export function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
