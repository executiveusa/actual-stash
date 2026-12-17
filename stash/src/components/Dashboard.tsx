import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStash } from '../hooks/useStash';
import { type User } from '../api';
import { Header } from './Header';
import { CategoryCard } from './CategoryCard';
import { TransactionModal } from './TransactionModal';
import { TransactionHistory } from './TransactionHistory';
import { DatesAndBankPanel } from './DatesAndBankPanel';
import { LandTrackerPanel } from './LandTrackerPanel';
import { AdvisorPanel } from './AdvisorPanel';
import { ConnectPanel } from './ConnectPanel';

const SavingRoomScene = lazy(() =>
  import('../hero/SavingRoomScene').then((m) => ({ default: m.SavingRoomScene }))
);

interface DashboardProps {
  user: User;
  onLogout: () => void;
}

type TabKey = 'envelopes' | 'bank' | 'land' | 'advisor' | 'connect';

export function Dashboard({ user, onLogout }: DashboardProps) {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');
  const { categories, transactions, total, addTransaction, loading, refresh } = useStash();
  const [tab, setTab] = useState<TabKey>('envelopes');
  const [modal, setModal] = useState<{
    categoryId: string;
    type: 'deposit' | 'withdrawal';
  } | null>(null);

  const activeCategory = modal ? categories.find((c) => c.id === modal.categoryId) : null;
  const savingBalance = categories.find((c) => c.id === 'saving')?.amount ?? 0;

  const formattedTotal = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(total);

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="dashboard notion-workspace">
      <Header user={user} onLogout={onLogout} />

      <main className="main">
        <div className="saving-room-card">
          <Suspense fallback={<div className="saving-room-loading" />}>
            <SavingRoomScene categories={categories} total={total} />
          </Suspense>
          <div className="saving-room-overlay">
            <div>
              <span className="saving-room-kicker">
                {es ? 'CUARTO DE AHORRO 3D' : '3D SAVING ROOM'}
              </span>
              <div className="total-amount">{formattedTotal}</div>
            </div>
            <div className="total-meta">
              {categories.length} {es ? 'sobres activos' : 'active envelopes'}
            </div>
          </div>
        </div>

        <nav className="stash-tabs" aria-label="Stash sections">
          <button
            type="button"
            className={`stash-tab ${tab === 'envelopes' ? 'active' : ''}`}
            onClick={() => setTab('envelopes')}
          >
            {es ? 'Sobres' : 'Envelopes'}
          </button>
          <button
            type="button"
            className={`stash-tab ${tab === 'bank' ? 'active' : ''}`}
            onClick={() => setTab('bank')}
          >
            {es ? 'Fechas y Banco' : 'Dates & Bank'}
          </button>
          <button
            type="button"
            className={`stash-tab ${tab === 'land' ? 'active' : ''}`}
            onClick={() => setTab('land')}
          >
            {es ? 'Tierras y Ejido' : 'Land & Ejido'}
          </button>
          <button
            type="button"
            className={`stash-tab ${tab === 'advisor' ? 'active' : ''}`}
            onClick={() => setTab('advisor')}
          >
            {es ? 'Asesor IA' : 'AI Advisor'}
          </button>
          <button
            type="button"
            className={`stash-tab ${tab === 'connect' ? 'active' : ''}`}
            onClick={() => setTab('connect')}
          >
            {es ? 'Bancos y Apps' : 'Banks & Connect'}
          </button>
        </nav>

        {tab === 'envelopes' && (
          <>
            <div className="categories-grid">
              {categories.map((cat) => (
                <CategoryCard
                  key={cat.id}
                  category={cat}
                  onAdd={(id) => setModal({ categoryId: id, type: 'deposit' })}
                  onRemove={(id) => setModal({ categoryId: id, type: 'withdrawal' })}
                />
              ))}
            </div>
            <TransactionHistory transactions={transactions} categories={categories} />
          </>
        )}

        {tab === 'bank' && (
          <DatesAndBankPanel savingBalance={savingBalance} onBalanceChanged={() => void refresh()} />
        )}

        {tab === 'land' && <LandTrackerPanel />}

        {tab === 'advisor' && <AdvisorPanel userName={user.name} />}

        {tab === 'connect' && <ConnectPanel />}
      </main>

      {modal && activeCategory && (
        <TransactionModal
          category={activeCategory}
          type={modal.type}
          onConfirm={async (amount, note) => {
            await addTransaction(modal.categoryId, amount, modal.type, note);
            setModal(null);
          }}
          onCancel={() => setModal(null)}
        />
      )}
    </div>
  );
}
