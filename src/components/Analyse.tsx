import { useMemo, useState } from 'react';
import { useApp } from '../state/AppContext';
import { analyser } from '../utils/analyse';
import { analyseIA, type AiRecommendation } from '../utils/ai';
import { CATEGORY_MAP } from '../categories';
import { formatCAD, formatCADRound, formatMonth } from '../utils/format';

export function Analyse() {
  const { transactions, settings } = useApp();
  const [aiResults, setAiResults] = useState<AiRecommendation[] | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const analyse = useMemo(
    () => analyser(transactions, settings.budgets),
    [transactions, settings.budgets],
  );

  const runAI = async () => {
    if (!settings.apiKey) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const recs = await analyseIA(settings.apiKey, analyse, settings.budgets);
      setAiResults(recs);
    } catch (e) {
      setAiError(
        e instanceof Error && /401|auth/i.test(e.message)
          ? 'Clé API invalide — vérifie-la dans les réglages.'
          : 'L’analyse IA a échoué. Vérifie ta connexion et réessaie.',
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1>Où optimiser?</h1>
      </header>

      <section className="card">
        <h2>💡 Suggestions</h2>
        <ul className="suggestion-list">
          {analyse.suggestions.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </section>

      {analyse.recurring.length > 0 && (
        <section className="card">
          <h2>🔁 Dépenses récurrentes</h2>
          <p className="card-sub">Même marchand 3 fois ou plus dans les 3 derniers mois.</p>
          <div className="simple-list">
            {analyse.recurring.slice(0, 8).map((r) => (
              <div key={r.merchant} className="simple-row">
                <span className="simple-main">
                  {CATEGORY_MAP[r.category].emoji} {r.merchant}
                  <span className="muted"> · {r.count} fois</span>
                </span>
                <span className="simple-amount">{formatCADRound(r.monthlyAvg)}/mois</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {analyse.topMerchants.length > 0 && (
        <section className="card">
          <h2>🏆 Top marchands (3 mois)</h2>
          <div className="simple-list">
            {analyse.topMerchants.map((m, i) => (
              <div key={m.merchant} className="simple-row">
                <span className="simple-main">
                  <span className="rank">{i + 1}</span> {m.merchant}
                  <span className="muted"> · {m.count} achat{m.count > 1 ? 's' : ''}</span>
                </span>
                <span className="simple-amount">{formatCAD(m.total)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {analyse.trends.length > 0 && (
        <section className="card">
          <h2>📈 Dépenses vs budget (3 mois)</h2>
          <div className="trend-list">
            {analyse.trends.map((t) => {
              const cat = CATEGORY_MAP[t.category];
              const max = Math.max(t.budget, ...t.byMonth.map((m) => m.spent), 1);
              return (
                <div key={t.category} className="trend-block">
                  <div className="trend-top">
                    <span>
                      {cat.emoji} {cat.label}
                    </span>
                    <span className="muted">
                      {t.trend === 'hausse' ? '↗ en hausse' : t.trend === 'baisse' ? '↘ en baisse' : '→ stable'}
                    </span>
                  </div>
                  <div className="trend-bars">
                    {t.byMonth.map((m) => (
                      <div key={m.month} className="trend-bar-col">
                        <div className="trend-bar-track">
                          <div
                            className={`trend-bar ${t.budget > 0 && m.spent > t.budget ? 'over' : ''}`}
                            style={{ height: `${Math.min(100, (m.spent / max) * 100)}%` }}
                          />
                        </div>
                        <span className="trend-bar-label">
                          {formatMonth(m.month).split(' ')[0].slice(0, 4)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {t.budget > 0 && (
                    <p className="trend-budget muted">Budget : {formatCAD(t.budget)}/mois</p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="card">
        <h2>✨ Analyse IA (optionnelle)</h2>
        {settings.apiKey ? (
          <>
            <p className="card-sub">
              Envoie un résumé agrégé (jamais tes transactions complètes) à Claude pour des
              recommandations personnalisées.
            </p>
            <button className="btn-primary full" disabled={aiLoading} onClick={runAI}>
              {aiLoading ? 'Analyse en cours…' : 'Lancer l’analyse IA'}
            </button>
            {aiError && <p className="alert error">{aiError}</p>}
            {aiResults && (
              <ul className="ai-list">
                {aiResults.map((r, i) => (
                  <li key={i}>
                    <strong>{r.titre}</strong>
                    <p>{r.detail}</p>
                    {r.economie_annuelle_estimee != null && (
                      <p className="ai-saving">
                        Économie estimée : ~{formatCADRound(r.economie_annuelle_estimee)}/année
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="card-sub">
            Ajoute une clé API Anthropic dans les réglages pour activer cette option. L’app
            fonctionne parfaitement sans — l’analyse locale ci-dessus est gratuite.
          </p>
        )}
      </section>
    </div>
  );
}
