export type TxType = 'depense' | 'revenu';

export type CategoryId =
  | 'epicerie'
  | 'resto'
  | 'auto'
  | 'logement'
  | 'abonnements'
  | 'projets'
  | 'sante'
  | 'loisirs'
  | 'autre'
  | 'revenu';

export interface Transaction {
  id: string;
  type: TxType;
  amount: number; // toujours positif; le type indique le sens
  category: CategoryId;
  note: string;
  date: string; // format ISO yyyy-mm-dd
  importKey?: string; // clé de déduplication pour les imports CSV
  createdAt: number;
}

export type Priorite = 'equilibre' | 'projets' | 'serrer';

/** Budgets mensuels par catégorie de dépense (exclut « revenu »). */
export type Budgets = Partial<Record<CategoryId, number>>;

export interface Settings {
  onboardingDone: boolean;
  revenuMensuel: number;
  depensesFixes: number;
  objectifEpargne: number;
  priorite: Priorite;
  budgets: Budgets;
  apiKey?: string;
}

export const DEFAULT_SETTINGS: Settings = {
  onboardingDone: false,
  revenuMensuel: 0,
  depensesFixes: 0,
  objectifEpargne: 0,
  priorite: 'equilibre',
  budgets: {},
};

export interface BackupFile {
  app: 'mon-budget';
  version: 1;
  exportedAt: string;
  settings: Settings;
  transactions: Transaction[];
}
