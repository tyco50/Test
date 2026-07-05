import type { Budgets, CategoryId, Priorite } from '../types';

/**
 * Poids de répartition (en %) du montant restant
 * (revenu − fixes − épargne) selon la priorité choisie.
 * Le logement est traité à part : il reçoit le montant des dépenses fixes.
 */
const WEIGHTS: Record<Priorite, Partial<Record<CategoryId, number>>> = {
  equilibre: {
    epicerie: 30,
    resto: 10,
    auto: 15,
    abonnements: 5,
    projets: 12,
    sante: 8,
    loisirs: 12,
    autre: 8,
  },
  projets: {
    epicerie: 28,
    resto: 7,
    auto: 14,
    abonnements: 4,
    projets: 25,
    sante: 7,
    loisirs: 8,
    autre: 7,
  },
  serrer: {
    epicerie: 40,
    resto: 4,
    auto: 16,
    abonnements: 3,
    projets: 8,
    sante: 10,
    loisirs: 6,
    autre: 13,
  },
};

export function suggestBudgets(
  revenu: number,
  fixes: number,
  epargne: number,
  priorite: Priorite,
): Budgets {
  const restant = Math.max(0, revenu - fixes - epargne);
  const weights = WEIGHTS[priorite];
  const budgets: Budgets = { logement: Math.round(fixes) };
  for (const [cat, pct] of Object.entries(weights)) {
    budgets[cat as CategoryId] = Math.round((restant * pct) / 100 / 5) * 5;
  }
  return budgets;
}

/** Budget mensuel total (toutes catégories de dépense). */
export function totalBudget(budgets: Budgets): number {
  return Object.entries(budgets)
    .filter(([cat]) => cat !== 'revenu')
    .reduce((sum, [, v]) => sum + (v ?? 0), 0);
}
