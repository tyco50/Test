import type { Budgets, CategoryId, Transaction } from '../types';
import { CATEGORY_MAP, EXPENSE_CATEGORIES } from '../categories';
import { formatCADRound } from './format';
import { lastMonths, monthKeyOf } from './dates';
import { normalizeMerchant } from './categorize';

export interface RecurringMerchant {
  merchant: string;
  count: number;
  total: number;
  monthlyAvg: number;
  category: CategoryId;
}

export interface TopMerchant {
  merchant: string;
  total: number;
  count: number;
  category: CategoryId;
}

export interface CategoryTrend {
  category: CategoryId;
  budget: number;
  byMonth: Array<{ month: string; spent: number }>;
  trend: 'hausse' | 'baisse' | 'stable';
  overBudgetMonths: number;
}

export interface Analyse {
  recurring: RecurringMerchant[];
  topMerchants: TopMerchant[];
  trends: CategoryTrend[];
  suggestions: string[];
  months: string[];
}

/** Nom de marchand « propre » : première note rencontrée, tronquée. */
function displayMerchant(note: string): string {
  return note.length > 40 ? note.slice(0, 40) + '…' : note;
}

export function analyser(transactions: Transaction[], budgets: Budgets): Analyse {
  const months = lastMonths(3);
  const monthSet = new Set(months);
  const expenses = transactions.filter(
    (t) => t.type === 'depense' && monthSet.has(monthKeyOf(t.date)),
  );
  const nbMonths = months.length;

  // — Regroupement par marchand —
  const byMerchant = new Map<string, { label: string; txs: Transaction[] }>();
  for (const t of expenses) {
    const key = normalizeMerchant(t.note) || '(sans description)';
    const entry = byMerchant.get(key);
    if (entry) entry.txs.push(t);
    else byMerchant.set(key, { label: displayMerchant(t.note), txs: [t] });
  }

  // — Dépenses récurrentes : même marchand ≥ 3 fois sur la période —
  const recurring: RecurringMerchant[] = [];
  for (const { label, txs } of byMerchant.values()) {
    if (txs.length >= 3) {
      const total = txs.reduce((s, t) => s + t.amount, 0);
      recurring.push({
        merchant: label,
        count: txs.length,
        total,
        monthlyAvg: total / nbMonths,
        category: txs[0].category,
      });
    }
  }
  recurring.sort((a, b) => b.monthlyAvg - a.monthlyAvg);

  // — Top 10 des marchands —
  const topMerchants: TopMerchant[] = [...byMerchant.values()]
    .map(({ label, txs }) => ({
      merchant: label,
      total: txs.reduce((s, t) => s + t.amount, 0),
      count: txs.length,
      category: txs[0].category,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 10);

  // — Tendance par catégorie sur 3 mois —
  const trends: CategoryTrend[] = [];
  for (const cat of EXPENSE_CATEGORIES) {
    const budget = budgets[cat.id] ?? 0;
    const byMonth = months.map((month) => ({
      month,
      spent: expenses
        .filter((t) => t.category === cat.id && monthKeyOf(t.date) === month)
        .reduce((s, t) => s + t.amount, 0),
    }));
    const totalSpent = byMonth.reduce((s, m) => s + m.spent, 0);
    if (totalSpent === 0 && budget === 0) continue;

    const first = byMonth[0].spent;
    const last = byMonth[byMonth.length - 1].spent;
    let trend: CategoryTrend['trend'] = 'stable';
    if (first > 0 || last > 0) {
      const delta = last - first;
      const base = Math.max(first, 1);
      if (delta / base > 0.15) trend = 'hausse';
      else if (delta / base < -0.15) trend = 'baisse';
    }
    const overBudgetMonths =
      budget > 0 ? byMonth.filter((m) => m.spent > budget).length : 0;

    trends.push({ category: cat.id, budget, byMonth, trend, overBudgetMonths });
  }
  trends.sort(
    (a, b) =>
      b.byMonth.reduce((s, m) => s + m.spent, 0) -
      a.byMonth.reduce((s, m) => s + m.spent, 0),
  );

  // — Suggestions par règles —
  const suggestions: string[] = [];

  const restoTxs = expenses.filter((t) => t.category === 'resto');
  if (restoTxs.length >= 3) {
    const total = restoTxs.reduce((s, t) => s + t.amount, 0);
    const parMois = total / nbMonths;
    if (parMois >= 40) {
      suggestions.push(
        `Tes restos/cafés totalisent ${formatCADRound(parMois)}/mois (${Math.round(
          restoTxs.length / nbMonths,
        )} visites). Couper de moitié = ~${formatCADRound((parMois / 2) * 12)}/année dans tes poches.`,
      );
    }
  }

  const abonnements = recurring.filter(
    (r) => r.category === 'abonnements' || r.count >= nbMonths * 1,
  );
  const abosDetectes = recurring.filter((r) => r.category === 'abonnements');
  if (abosDetectes.length >= 2) {
    const totalAbos = abosDetectes.reduce((s, r) => s + r.monthlyAvg, 0);
    suggestions.push(
      `${abosDetectes.length} abonnements détectés pour ${formatCADRound(
        totalAbos,
      )}/mois — vérifie si tu les utilises tous. En couper un seul, ça paraît sur l'année.`,
    );
  }

  for (const t of trends) {
    if (t.budget > 0 && t.overBudgetMonths >= nbMonths) {
      const avg =
        t.byMonth.reduce((s, m) => s + m.spent, 0) / nbMonths;
      const cat = CATEGORY_MAP[t.category];
      if (t.category === 'epicerie') {
        suggestions.push(
          `Ton épicerie dépasse le budget ${nbMonths} mois de suite (~${formatCADRound(
            avg,
          )}/mois). Réajuste le budget ou vise ${formatCADRound(avg / 4.33)}/semaine.`,
        );
      } else {
        suggestions.push(
          `${cat.emoji} ${cat.label} dépasse le budget ${nbMonths} mois de suite (~${formatCADRound(
            avg,
          )}/mois vs ${formatCADRound(t.budget)} prévu). Ajuste le budget ou surveille cette catégorie.`,
        );
      }
    }
  }

  const habitudes = abonnements.filter(
    (r) => r.category !== 'abonnements' && r.count >= 6 && r.monthlyAvg >= 30,
  );
  for (const h of habitudes.slice(0, 2)) {
    suggestions.push(
      `« ${h.merchant} » revient souvent (${h.count} fois, ${formatCADRound(
        h.monthlyAvg,
      )}/mois). Une habitude à surveiller?`,
    );
  }

  if (!suggestions.length && expenses.length > 0) {
    suggestions.push(
      'Rien d’alarmant dans tes dépenses des 3 derniers mois. Continue comme ça! 👍',
    );
  }
  if (!expenses.length) {
    suggestions.push(
      'Pas encore assez de données. Ajoute des transactions ou importe un relevé KOHO pour obtenir des recommandations.',
    );
  }

  return { recurring, topMerchants, trends, suggestions, months };
}
