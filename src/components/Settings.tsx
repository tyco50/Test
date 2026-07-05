import { useRef, useState } from 'react';
import { useApp } from '../state/AppContext';
import { EXPENSE_CATEGORIES } from '../categories';
import type { CategoryId } from '../types';
import { formatCAD } from '../utils/format';
import { totalBudget } from '../utils/budget';
import { downloadBackup, makeBackup, parseBackup } from '../utils/backup';

export function Settings({ onRestartOnboarding }: { onRestartOnboarding: () => void }) {
  const { settings, transactions, updateSettings, replaceAll, eraseAll } = useApp();
  const [apiKey, setApiKey] = useState(settings.apiKey ?? '');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const setBudget = (cat: CategoryId, value: number) => {
    void updateSettings({ budgets: { ...settings.budgets, [cat]: value } });
  };

  const exportData = () => {
    downloadBackup(makeBackup(settings, transactions));
    setMessage('Sauvegarde téléchargée. Garde-la en lieu sûr (iCloud, Fichiers…).');
  };

  const importData = async (file: File) => {
    setError(null);
    setMessage(null);
    try {
      const backup = parseBackup(await file.text());
      if (
        !window.confirm(
          `Restaurer cette sauvegarde? (${backup.transactions.length} transactions, exportée le ${backup.exportedAt.slice(0, 10)}). Les données actuelles seront remplacées.`,
        )
      ) {
        return;
      }
      await replaceAll(backup.settings, backup.transactions);
      setMessage('Données restaurées avec succès. ✅');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Import impossible.');
    } finally {
      if (importInput.current) importInput.current.value = '';
    }
  };

  const eraseEverything = async () => {
    if (!window.confirm('Effacer TOUTES les données (transactions, budgets, réglages)?')) return;
    if (!window.confirm('Vraiment sûr? Cette action est irréversible. Pense à exporter avant.')) return;
    await eraseAll();
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1>Réglages</h1>
      </header>

      {message && <p className="alert success">{message}</p>}
      {error && <p className="alert error">{error}</p>}

      <section className="card">
        <h2>🧮 Budgets mensuels</h2>
        <div className="budget-edit-list">
          {EXPENSE_CATEGORIES.map((cat) => (
            <label key={cat.id} className="budget-edit-row">
              <span>
                {cat.emoji} {cat.label}
              </span>
              <div className="money-input small">
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="5"
                  value={settings.budgets[cat.id] ?? 0}
                  onChange={(e) => setBudget(cat.id, Number(e.target.value) || 0)}
                />
                <span>$</span>
              </div>
            </label>
          ))}
        </div>
        <p className="budget-total">
          Total : <strong>{formatCAD(totalBudget(settings.budgets))}</strong>/mois
        </p>
        <button className="btn-secondary full" onClick={onRestartOnboarding}>
          🧙 Refaire l’assistant de démarrage
        </button>
      </section>

      <section className="card">
        <h2>💾 Sauvegarde</h2>
        <p className="card-sub">
          Tes données restent sur ton appareil. Exporte-les régulièrement en JSON pour ne rien
          perdre.
        </p>
        <button className="btn-secondary full" onClick={exportData}>
          ⬇️ Exporter mes données (JSON)
        </button>
        <input
          ref={importInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void importData(f);
          }}
        />
        <button className="btn-secondary full" onClick={() => importInput.current?.click()}>
          ⬆️ Réimporter une sauvegarde
        </button>
      </section>

      <section className="card">
        <h2>✨ Analyse IA (optionnel)</h2>
        <p className="card-sub">
          Colle une clé API Anthropic pour activer le bouton « Analyse IA » dans l’onglet
          Analyse. C’est payant à l’usage (quelques cennes par analyse). L’app fonctionne
          parfaitement sans.
        </p>
        <label className="field">
          <span>Clé API Anthropic</span>
          <input
            type="password"
            placeholder="sk-ant-…"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            autoComplete="off"
          />
        </label>
        <button
          className="btn-secondary full"
          onClick={() => {
            void updateSettings({ apiKey: apiKey.trim() || undefined });
            setMessage(apiKey.trim() ? 'Clé API enregistrée.' : 'Clé API retirée.');
          }}
        >
          Enregistrer la clé
        </button>
      </section>

      <section className="card danger-zone">
        <h2>🧨 Zone dangereuse</h2>
        <button className="btn-danger full" onClick={eraseEverything}>
          Effacer toutes les données
        </button>
      </section>

      <p className="footer-note">
        Mon Budget · 100 % hors-ligne · tes données ne quittent jamais ton appareil (sauf si tu
        utilises l’analyse IA, qui envoie un résumé agrégé à Anthropic).
      </p>
    </div>
  );
}
