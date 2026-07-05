import { useState } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { TabBar, type Tab } from './components/TabBar';
import { Dashboard } from './components/Dashboard';
import { Transactions } from './components/Transactions';
import { Analyse } from './components/Analyse';
import { Settings } from './components/Settings';
import { Onboarding } from './components/Onboarding';

function Shell() {
  const { ready, settings } = useApp();
  const [tab, setTab] = useState<Tab>('sommaire');
  const [redoOnboarding, setRedoOnboarding] = useState(false);

  if (!ready) {
    return <div className="loading">Chargement…</div>;
  }

  if (!settings.onboardingDone || redoOnboarding) {
    return (
      <Onboarding
        onDone={() => {
          setRedoOnboarding(false);
          setTab('sommaire');
        }}
      />
    );
  }

  return (
    <>
      <main className="content">
        {tab === 'sommaire' && <Dashboard />}
        {tab === 'transactions' && <Transactions />}
        {tab === 'analyse' && <Analyse />}
        {tab === 'reglages' && (
          <Settings onRestartOnboarding={() => setRedoOnboarding(true)} />
        )}
      </main>
      <TabBar tab={tab} onChange={setTab} />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
