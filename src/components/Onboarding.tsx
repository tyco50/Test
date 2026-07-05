import { useMemo, useState } from 'react';
import type { Budgets, CategoryId, Priorite } from '../types';
import { EXPENSE_CATEGORIES } from '../categories';
import { suggestBudgets, totalBudget } from '../utils/budget';
import { formatCAD, formatCADRound } from '../utils/format';
import { useApp } from '../state/AppContext';

const PRIORITES: Array<{ id: Priorite; label: string; desc: string }> = [
  {
    id: 'equilibre',
    label: '⚖️ Équilibré',
    desc: 'Un peu de tout, sans se priver ni exagérer.',
  },
  {
    id: 'projets',
    label: '🔧 Mes projets',
    desc: 'Plus de budget pour le bricolage et l’atelier.',
  },
  {
    id: 'serrer',
    label: '🪙 Serrer la vis',
    desc: 'On coupe le superflu, on garde l’essentiel.',
  },
];

function NumberInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="money-input">
      <input
        type="number"
        inputMode="decimal"
        min="0"
        step="10"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
      <span>$</span>
    </div>
  );
}

export function Onboarding({ onDone }: { onDone?: () => void }) {
  const { settings, updateSettings } = useApp();
  const [step, setStep] = useState(0);
  const [revenu, setRevenu] = useState(settings.revenuMensuel ? String(settings.revenuMensuel) : '');
  const [fixes, setFixes] = useState(settings.depensesFixes ? String(settings.depensesFixes) : '');
  const [epargne, setEpargne] = useState(
    settings.objectifEpargne ? String(settings.objectifEpargne) : '',
  );
  const [priorite, setPriorite] = useState<Priorite>(settings.priorite);
  const [budgets, setBudgets] = useState<Budgets | null>(null);

  const revenuNum = Number(revenu) || 0;
  const fixesNum = Number(fixes) || 0;
  const epargneNum = Number(epargne) || 0;
  const restant = Math.max(0, revenuNum - fixesNum - epargneNum);

  const effectiveBudgets = useMemo(
    () => budgets ?? suggestBudgets(revenuNum, fixesNum, epargneNum, priorite),
    [budgets, revenuNum, fixesNum, epargneNum, priorite],
  );

  const next = () => setStep((s) => s + 1);
  const back = () => setStep((s) => Math.max(0, s - 1));

  const confirm = async () => {
    await updateSettings({
      onboardingDone: true,
      revenuMensuel: revenuNum,
      depensesFixes: fixesNum,
      objectifEpargne: epargneNum,
      priorite,
      budgets: effectiveBudgets,
    });
    onDone?.();
  };

  return (
    <div className="onboarding">
      <div className="onboarding-progress">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`dot ${i <= step ? 'filled' : ''}`} />
        ))}
      </div>

      {step === 0 && (
        <section className="onboarding-step">
          <h1>Salut! 👋</h1>
          <p>
            On va monter ton budget ensemble, ça prend deux minutes. Première question :
            <strong> combien tu rentres par mois, net dans tes poches?</strong>
          </p>
          <NumberInput value={revenu} onChange={setRevenu} placeholder="Ex. : 3200" />
          <button className="btn-primary" disabled={revenuNum <= 0} onClick={next}>
            Continuer
          </button>
        </section>
      )}

      {step === 1 && (
        <section className="onboarding-step">
          <h1>Le toit 🏠</h1>
          <p>
            Combien te coûte ton logement chaque mois? Compte le loyer ou l’hypothèque, l’Hydro,
            l’internet pis le cell — bref, <strong>toutes tes dépenses fixes</strong>.
          </p>
          <NumberInput value={fixes} onChange={setFixes} placeholder="Ex. : 1400" />
          <div className="onboarding-nav">
            <button className="btn-secondary" onClick={back}>
              Retour
            </button>
            <button className="btn-primary" disabled={fixesNum <= 0} onClick={next}>
              Continuer
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="onboarding-step">
          <h1>Le bas de laine 🧦</h1>
          <p>
            Combien tu veux mettre de côté chaque mois? Même un petit montant, c’est un
            bon départ. (Mets 0 si c’est pas le moment.)
          </p>
          <NumberInput value={epargne} onChange={setEpargne} placeholder="Ex. : 300" />
          {revenuNum > 0 && epargneNum + fixesNum > revenuNum && (
            <p className="warn">
              Oups — fixes + épargne dépassent ton revenu. Ajuste un des montants.
            </p>
          )}
          <div className="onboarding-nav">
            <button className="btn-secondary" onClick={back}>
              Retour
            </button>
            <button
              className="btn-primary"
              disabled={epargne === '' || epargneNum + fixesNum > revenuNum}
              onClick={next}
            >
              Continuer
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="onboarding-step">
          <h1>Tes priorités 🎯</h1>
          <p>
            Il te reste <strong>{formatCADRound(restant)}</strong> par mois à répartir. On le
            répartit comment?
          </p>
          <div className="priorite-list">
            {PRIORITES.map((p) => (
              <button
                key={p.id}
                className={`priorite-card ${priorite === p.id ? 'selected' : ''}`}
                onClick={() => {
                  setPriorite(p.id);
                  setBudgets(null);
                }}
              >
                <strong>{p.label}</strong>
                <span>{p.desc}</span>
              </button>
            ))}
          </div>
          <div className="onboarding-nav">
            <button className="btn-secondary" onClick={back}>
              Retour
            </button>
            <button className="btn-primary" onClick={next}>
              Voir mon budget
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="onboarding-step">
          <h1>Ton budget suggéré 📋</h1>
          <p>Ajuste les montants comme tu veux avant de confirmer.</p>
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
                    value={effectiveBudgets[cat.id] ?? 0}
                    onChange={(e) =>
                      setBudgets({
                        ...effectiveBudgets,
                        [cat.id as CategoryId]: Number(e.target.value) || 0,
                      })
                    }
                  />
                  <span>$</span>
                </div>
              </label>
            ))}
          </div>
          <p className="budget-total">
            Total budgété : <strong>{formatCAD(totalBudget(effectiveBudgets))}</strong>
            {' — '}épargne visée : <strong>{formatCAD(epargneNum)}</strong>
          </p>
          <div className="onboarding-nav">
            <button className="btn-secondary" onClick={back}>
              Retour
            </button>
            <button className="btn-primary" onClick={confirm}>
              C’est parti! 🚀
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
