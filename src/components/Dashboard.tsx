import { useMemo } from 'react';
import { useApp } from '../state/AppContext';
import { EXPENSE_CATEGORIES } from '../categories';
import { formatCAD, formatMonth } from '../utils/format';
import { currentMonthKey, monthKeyOf } from '../utils/dates';
import { totalBudget } from '../utils/budget';

export function Dashboard() {
  const { settings, transactions } = useApp();
  const month = currentMonthKey();

  const { spent, income, byCategory } = useMemo(() => {
    const monthTxs = transactions.filter((t) => monthKeyOf(t.date) === month);
    const spent = monthTxs
      .filter((t) => t.type === 'depense')
      .reduce((s, t) => s + t.amount, 0);
    const income = monthTxs
      .filter((t) => t.type === 'revenu')
      .reduce((s, t) => s + t.amount, 0);
    const byCategory = new Map<string, number>();
    for (const t of monthTxs) {
      if (t.type === 'depense') {
        byCategory.set(t.category, (byCategory.get(t.category) ?? 0) + t.amount);
      }
    }
    return { spent, income, byCategory };
  }, [transactions, month]);

  const budget = totalBudget(settings.budgets);
  const remaining = budget - spent;
  const ratio = budget > 0 ? spent / budget : 0;
  const gaugeState = ratio >= 1 ? 'over' : ratio >= 0.85 ? 'warn' : 'ok';

  return (
    <div className="page">
      <header className="page-header">
        <h1>{formatMonth(month)}</h1>
      </header>

      <section className={`hero-card ${gaugeState}`}>
        <p className="hero-label">{remaining >= 0 ? 'Il te reste' : 'Dépassement de'}</p>
        <p className="hero-amount">{formatCAD(Math.abs(remaining))}</p>
        <div
          className="gauge"
          role="progressbar"
          aria-valuenow={Math.round(ratio * 100)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="gauge-fill" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </div>
        <p className="hero-sub">
          {formatCAD(spent)} dépensé sur un budget de {formatCAD(budget)}
        </p>
      </section>

      <section className="stat-row">
        <div className="stat-card income">
          <span className="stat-label">Revenus</span>
          <span className="stat-value">{formatCAD(income)}</span>
        </div>
        <div className="stat-card expense">
          <span className="stat-label">Dépenses</span>
          <span className="stat-value">{formatCAD(spent)}</span>
        </div>
      </section>

      <section className="card">
        <h2>Par catégorie</h2>
        <div className="cat-progress-list">
          {EXPENSE_CATEGORIES.map((cat) => {
            const catSpent = byCategory.get(cat.id) ?? 0;
            const catBudget = settings.budgets[cat.id] ?? 0;
            if (catSpent === 0 && catBudget === 0) return null;
            const catRatio = catBudget > 0 ? catSpent / catBudget : catSpent > 0 ? 1 : 0;
            const over = catBudget > 0 && catSpent > catBudget;
            return (
              <div key={cat.id} className="cat-progress">
                <div className="cat-progress-top">
                  <span>
                    {cat.emoji} {cat.label}
                  </span>
                  <span className={over ? 'over-text' : ''}>
                    {formatCAD(catSpent)}
                    <span className="muted"> / {formatCAD(catBudget)}</span>
                  </span>
                </div>
                <div className="bar">
                  <div
                    className={`bar-fill ${over ? 'over' : ''}`}
                    style={{ width: `${Math.min(100, catRatio * 100)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
