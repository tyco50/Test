import { useState } from 'react';
import type { CategoryId, Transaction, TxType } from '../types';
import { CATEGORIES, EXPENSE_CATEGORIES } from '../categories';
import { todayISO } from '../utils/dates';
import { newId } from '../db';
import { useApp } from '../state/AppContext';
import { BottomSheet } from './BottomSheet';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function TransactionForm({ open, onClose }: Props) {
  const { addTransaction } = useApp();
  const [type, setType] = useState<TxType>('depense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<CategoryId>('epicerie');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayISO());

  const amountNum = Number(amount.replace(',', '.')) || 0;

  const save = async () => {
    const tx: Transaction = {
      id: newId(),
      type,
      amount: amountNum,
      category: type === 'revenu' ? 'revenu' : category,
      note: note.trim(),
      date,
      createdAt: Date.now(),
    };
    await addTransaction(tx);
    setAmount('');
    setNote('');
    setDate(todayISO());
    onClose();
  };

  const cats = type === 'revenu' ? CATEGORIES.filter((c) => !c.isExpense) : EXPENSE_CATEGORIES;

  return (
    <BottomSheet open={open} onClose={onClose} title="Nouvelle transaction">
      <div className="segmented">
        <button
          className={type === 'depense' ? 'active expense' : ''}
          onClick={() => setType('depense')}
        >
          Dépense
        </button>
        <button
          className={type === 'revenu' ? 'active income' : ''}
          onClick={() => {
            setType('revenu');
            setCategory('revenu');
          }}
        >
          Revenu
        </button>
      </div>

      <div className="money-input big">
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          placeholder="0,00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          autoFocus
        />
        <span>$</span>
      </div>

      {type === 'depense' && (
        <div className="cat-grid">
          {cats.map((c) => (
            <button
              key={c.id}
              className={`cat-chip ${category === c.id ? 'selected' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              <span className="cat-chip-emoji">{c.emoji}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      )}

      <label className="field">
        <span>Note</span>
        <input
          type="text"
          placeholder="Ex. : IGA, essence, cadeau…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Date</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>

      <button className="btn-primary full" disabled={amountNum <= 0} onClick={save}>
        Ajouter {type === 'depense' ? 'la dépense' : 'le revenu'}
      </button>
    </BottomSheet>
  );
}
