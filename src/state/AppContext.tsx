import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Settings, Transaction } from '../types';
import { DEFAULT_SETTINGS } from '../types';
import * as db from '../db';

interface AppState {
  ready: boolean;
  settings: Settings;
  transactions: Transaction[];
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  addTransaction: (tx: Transaction) => Promise<void>;
  addTransactions: (txs: Transaction[]) => Promise<void>;
  updateTransaction: (tx: Transaction) => Promise<void>;
  removeTransaction: (id: string) => Promise<void>;
  replaceAll: (settings: Settings, txs: Transaction[]) => Promise<void>;
  eraseAll: () => Promise<void>;
}

const AppContext = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  useEffect(() => {
    (async () => {
      const [s, txs] = await Promise.all([db.loadSettings(), db.loadTransactions()]);
      setSettings(s);
      setTransactions(txs);
      setReady(true);
    })();
  }, []);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void db.saveSettings(next);
      return next;
    });
  }, []);

  const reload = useCallback(async () => {
    setTransactions(await db.loadTransactions());
  }, []);

  const addTransaction = useCallback(
    async (tx: Transaction) => {
      await db.putTransaction(tx);
      await reload();
    },
    [reload],
  );

  const addTransactions = useCallback(
    async (txs: Transaction[]) => {
      await db.putTransactions(txs);
      await reload();
    },
    [reload],
  );

  const updateTransaction = useCallback(
    async (tx: Transaction) => {
      await db.putTransaction(tx);
      await reload();
    },
    [reload],
  );

  const removeTransaction = useCallback(
    async (id: string) => {
      await db.deleteTransaction(id);
      await reload();
    },
    [reload],
  );

  const replaceAll = useCallback(async (s: Settings, txs: Transaction[]) => {
    await db.clearAll();
    await db.saveSettings(s);
    await db.putTransactions(txs);
    setSettings(s);
    setTransactions(await db.loadTransactions());
  }, []);

  const eraseAll = useCallback(async () => {
    await db.clearAll();
    setSettings(DEFAULT_SETTINGS);
    setTransactions([]);
  }, []);

  return (
    <AppContext.Provider
      value={{
        ready,
        settings,
        transactions,
        updateSettings,
        addTransaction,
        addTransactions,
        updateTransaction,
        removeTransaction,
        replaceAll,
        eraseAll,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppState {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp doit être utilisé dans <AppProvider>');
  return ctx;
}
