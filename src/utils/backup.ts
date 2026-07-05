import type { BackupFile, Settings, Transaction } from '../types';

export function makeBackup(settings: Settings, transactions: Transaction[]): BackupFile {
  return {
    app: 'mon-budget',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings,
    transactions,
  };
}

export function downloadBackup(backup: BackupFile): void {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mon-budget-${backup.exportedAt.slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseBackup(jsonText: string): BackupFile {
  let data: unknown;
  try {
    data = JSON.parse(jsonText);
  } catch {
    throw new Error('Ce fichier n’est pas un JSON valide.');
  }
  const backup = data as Partial<BackupFile>;
  if (backup.app !== 'mon-budget' || !Array.isArray(backup.transactions) || !backup.settings) {
    throw new Error('Ce fichier ne ressemble pas à une sauvegarde de Mon Budget.');
  }
  return backup as BackupFile;
}
