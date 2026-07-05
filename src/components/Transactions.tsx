import { useMemo, useRef, useState } from 'react';
import type { CategoryId, Transaction } from '../types';
import { CATEGORIES, CATEGORY_MAP, EXPENSE_CATEGORIES } from '../categories';
import { formatCAD, formatDay, formatMonth } from '../utils/format';
import { currentMonthKey, monthKeyOf, shiftMonth } from '../utils/dates';
import { parseKohoCSV, ImportError, type ImportResult } from '../utils/csv';
import { existingImportKeys } from '../db';
import { useApp } from '../state/AppContext';
import { TransactionForm } from './TransactionForm';
import { BottomSheet } from './BottomSheet';

export function Transactions() {
  const { transactions, updateTransaction, removeTransaction, addTransactions } = useApp();
  const [month, setMonth] = useState(currentMonthKey());
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [importSummary, setImportSummary] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const monthTxs = useMemo(
    () => transactions.filter((t) => monthKeyOf(t.date) === month),
    [transactions, month],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of monthTxs) {
      const list = map.get(t.date);
      if (list) list.push(t);
      else map.set(t.date, [t]);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [monthTxs]);

  const onFile = async (file: File) => {
    setImporting(true);
    setImportError(null);
    setImportSummary(null);
    try {
      const text = await file.text();
      const keys = await existingImportKeys();
      const result = parseKohoCSV(text, keys);
      await addTransactions(result.imported);
      setImportSummary(result);
      if (result.imported.length) {
        setMonth(monthKeyOf(result.imported[0].date));
      }
    } catch (e) {
      setImportError(
        e instanceof ImportError
          ? e.message
          : 'Erreur inattendue pendant l’import. Vérifie le fichier et réessaie.',
      );
    } finally {
      setImporting(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const changeCategory = async (tx: Transaction, cat: CategoryId) => {
    await updateTransaction({ ...tx, category: cat });
    setEditing(null);
  };

  const confirmDelete = async (tx: Transaction) => {
    if (window.confirm(`Supprimer « ${tx.note || CATEGORY_MAP[tx.category].label} » (${formatCAD(tx.amount)})?`)) {
      await removeTransaction(tx.id);
      setEditing(null);
    }
  };

  return (
    <div className="page">
      <header className="page-header month-nav">
        <button aria-label="Mois précédent" onClick={() => setMonth(shiftMonth(month, -1))}>
          ‹
        </button>
        <h1>{formatMonth(month)}</h1>
        <button aria-label="Mois suivant" onClick={() => setMonth(shiftMonth(month, 1))}>
          ›
        </button>
      </header>

      <div className="import-row">
        <input
          ref={fileInput}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
          }}
        />
        <button
          className="btn-secondary full"
          disabled={importing}
          onClick={() => fileInput.current?.click()}
        >
          {importing ? 'Import en cours…' : '📄 Importer un relevé CSV (KOHO)'}
        </button>
      </div>

      {importError && <p className="alert error">{importError}</p>}
      {importSummary && (
        <p className="alert success">
          ✅ {importSummary.imported.length} transaction
          {importSummary.imported.length > 1 ? 's' : ''} importée
          {importSummary.imported.length > 1 ? 's' : ''}, {importSummary.duplicates} doublon
          {importSummary.duplicates > 1 ? 's' : ''} ignoré
          {importSummary.duplicates > 1 ? 's' : ''}
          {importSummary.skipped > 0 ? `, ${importSummary.skipped} ligne(s) illisible(s)` : ''}.
          Tape une transaction pour réviser sa catégorie.
        </p>
      )}

      {byDay.length === 0 && (
        <p className="empty">
          Aucune transaction ce mois-ci. Ajoute-en une avec le bouton +, ou importe ton relevé
          KOHO.
        </p>
      )}

      {byDay.map(([day, txs]) => (
        <section key={day} className="day-group">
          <h2 className="day-title">{formatDay(day)}</h2>
          <div className="tx-list">
            {txs.map((tx) => {
              const cat = CATEGORY_MAP[tx.category];
              return (
                <button key={tx.id} className="tx-row" onClick={() => setEditing(tx)}>
                  <span className="tx-emoji">{cat.emoji}</span>
                  <span className="tx-main">
                    <span className="tx-note">{tx.note || cat.label}</span>
                    <span className="tx-cat">{cat.label}</span>
                  </span>
                  <span className={`tx-amount ${tx.type === 'revenu' ? 'income' : ''}`}>
                    {tx.type === 'revenu' ? '+' : '−'}
                    {formatCAD(tx.amount)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      <button className="fab" aria-label="Ajouter une transaction" onClick={() => setFormOpen(true)}>
        +
      </button>

      <TransactionForm open={formOpen} onClose={() => setFormOpen(false)} />

      <BottomSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing ? editing.note || CATEGORY_MAP[editing.category].label : ''}
      >
        {editing && (
          <>
            <p className="edit-amount">
              {editing.type === 'revenu' ? '+' : '−'}
              {formatCAD(editing.amount)} · {formatDay(editing.date)}
            </p>
            <p className="edit-hint">Changer la catégorie :</p>
            <div className="cat-grid">
              {(editing.type === 'revenu'
                ? CATEGORIES.filter((c) => !c.isExpense)
                : EXPENSE_CATEGORIES
              ).map((c) => (
                <button
                  key={c.id}
                  className={`cat-chip ${editing.category === c.id ? 'selected' : ''}`}
                  onClick={() => changeCategory(editing, c.id)}
                >
                  <span className="cat-chip-emoji">{c.emoji}</span>
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
            <button className="btn-danger full" onClick={() => confirmDelete(editing)}>
              🗑️ Supprimer la transaction
            </button>
          </>
        )}
      </BottomSheet>
    </div>
  );
}
