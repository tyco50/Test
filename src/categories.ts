import type { CategoryId } from './types';

export interface CategoryDef {
  id: CategoryId;
  label: string;
  emoji: string;
  isExpense: boolean;
}

export const CATEGORIES: CategoryDef[] = [
  { id: 'epicerie', label: 'Épicerie', emoji: '🛒', isExpense: true },
  { id: 'resto', label: 'Resto/Café', emoji: '🍔', isExpense: true },
  { id: 'auto', label: 'Auto/Essence', emoji: '⛽', isExpense: true },
  { id: 'logement', label: 'Logement/Services', emoji: '🏠', isExpense: true },
  { id: 'abonnements', label: 'Abonnements', emoji: '📺', isExpense: true },
  { id: 'projets', label: 'Projets/Atelier', emoji: '🔧', isExpense: true },
  { id: 'sante', label: 'Santé', emoji: '💊', isExpense: true },
  { id: 'loisirs', label: 'Loisirs', emoji: '🎮', isExpense: true },
  { id: 'autre', label: 'Autre', emoji: '📦', isExpense: true },
  { id: 'revenu', label: 'Revenu', emoji: '💰', isExpense: false },
];

export const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.isExpense);

export const CATEGORY_MAP: Record<CategoryId, CategoryDef> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
) as Record<CategoryId, CategoryDef>;
