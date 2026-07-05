export type Tab = 'sommaire' | 'transactions' | 'analyse' | 'reglages';

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'sommaire', label: 'Sommaire', icon: '📊' },
  { id: 'transactions', label: 'Transactions', icon: '🧾' },
  { id: 'analyse', label: 'Analyse', icon: '🔎' },
  { id: 'reglages', label: 'Réglages', icon: '⚙️' },
];

export function TabBar({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="tabbar" aria-label="Navigation principale">
      {TABS.map((t) => (
        <button
          key={t.id}
          className={`tabbar-item ${tab === t.id ? 'active' : ''}`}
          onClick={() => onChange(t.id)}
          aria-current={tab === t.id ? 'page' : undefined}
        >
          <span className="tabbar-icon" aria-hidden="true">
            {t.icon}
          </span>
          <span className="tabbar-label">{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
