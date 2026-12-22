import { Suspense, lazy, useMemo, useState } from 'react';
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
type SortKey = 'amount' | 'name';

export function Dashboard({ user, onLogout }: DashboardProps) {
  const { i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');
  const { categories, transactions, total, addTransaction, loading, refresh } = useStash();
  const [tab, setTab] = useState<TabKey>('envelopes');
  const [sortBy, setSortBy] = useState<SortKey>('amount');
  const [show3d, setShow3d] = useState(true);
  const [modal, setModal] = useState<{
    categoryId: string;
    type: 'deposit' | 'withdrawal';
  } | null>(null);

  const activeCategory = modal ? categories.find((c) => c.id === modal.categoryId) : null;
  const savingBalance = categories.find((c) => c.id === 'saving')?.amount ?? 0;

  const sortedCategories = useMemo(() => {
    const copy = [...categories];
    if (sortBy === 'amount') {
      copy.sort((a, b) => b.amount - a.amount);
    } else {
      copy.sort((a, b) =>
        (es ? a.nameEs : a.name).localeCompare(es ? b.nameEs : b.name)
      );
    }
    return copy;
  }, [categories, sortBy, es]);

  const formattedTotal = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(total);

  const navItems: { key: TabKey; label: string; icon: JSX.Element }[] = [
    {
      key: 'envelopes',
      label: es ? 'Sobres' : 'Envelopes',
      icon: (
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="3" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      ),
    },
    {
      key: 'bank',
      label: es ? 'Banco' : 'Bank',
      icon: (
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 10h18M5 10v8M10 10v8M14 10v8M19 10v8M2 20h20M12 3 2 8v2h20V8L12 3Z" />
        </svg>
      ),
    },
    {
      key: 'land',
      label: es ? 'Tierras' : 'Land',
      icon: (
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 21s-6-5.2-6-10a6 6 0 1 1 12 0c0 4.8-6 10-6 10Z" />
          <circle cx="12" cy="11" r="2.2" />
        </svg>
      ),
    },
    {
      key: 'advisor',
      label: es ? 'Asesor' : 'Advisor',
      icon: (
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" />
        </svg>
      ),
    },
    {
      key: 'connect',
      label: es ? 'Apps' : 'Connect',
      icon: (
        <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="loading">
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div className="dashboard notion-workspace mobile-first-dash">
      <Header user={user} onLogout={onLogout} />

      <main className="main dash-main">
        {/* Hero Balance + Collapsible 3D Saving Room */}
        {show3d ? (
          <div className="saving-room-card">
            <Suspense fallback={<div className="saving-room-loading" />}>
              <SavingRoomScene categories={categories} total={total} />
            </Suspense>
            <button
              type="button"
              className="room-toggle-pill"
              onClick={() => setShow3d(false)}
              aria-label={es ? 'Compactar vista 3D' : 'Compact 3D view'}
            >
              {es ? 'Compacto' : 'Compact'}
            </button>
            <div className="saving-room-overlay">
              <div>
                <span className="saving-room-kicker">
                  {es ? 'TOTAL EN SOBRES' : 'TOTAL STASHED'}
                </span>
                <div className="total-amount dash-total-amount">{formattedTotal}</div>
              </div>
              <div className="total-meta-pill">
                {categories.length} {es ? 'sobres' : 'envelopes'}
              </div>
            </div>
          </div>
        ) : (
          <div className="compact-balance-bar">
            <div>
              <span className="saving-room-kicker">
                {es ? 'TOTAL EN SOBRES' : 'TOTAL STASHED'}
              </span>
              <div className="total-amount dash-total-amount">{formattedTotal}</div>
            </div>
            <button
              type="button"
              className="room-toggle-inline"
              onClick={() => setShow3d(true)}
            >
              3D
            </button>
          </div>
        )}

        {/* Desktop segmented tabs (hidden on mobile where bottom thumb-dock takes over) */}
        <nav className="desktop-tabs" aria-label="Stash sections">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`desktop-tab ${tab === item.key ? 'active' : ''}`}
              onClick={() => setTab(item.key)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        {tab === 'envelopes' && (
          <>
            <section className="envelopes-section">
              <div className="list-section-head">
                <div className="list-section-left">
                  <h2 className="list-section-title">{es ? 'Sobres' : 'Envelopes'}</h2>
                  <span className="list-section-count">{categories.length}</span>
                </div>
                <button
                  type="button"
                  className="sort-pill"
                  onClick={() => setSortBy((s) => (s === 'amount' ? 'name' : 'amount'))}
                >
                  {sortBy === 'amount'
                    ? es ? 'Mayor saldo' : 'Highest'
                    : 'A–Z'}
                </button>
              </div>

              <div className="inset-list" role="list">
                {sortedCategories.map((cat) => (
                  <CategoryCard
                    key={cat.id}
                    category={cat}
                    onAdd={(id) => setModal({ categoryId: id, type: 'deposit' })}
                    onRemove={(id) => setModal({ categoryId: id, type: 'withdrawal' })}
                  />
                ))}
              </div>
            </section>

            <TransactionHistory transactions={transactions} categories={categories} />
          </>
        )}

        {tab === 'bank' && (
          <DatesAndBankPanel
            savingBalance={savingBalance}
            totalBalance={total}
            onBalanceChanged={() => void refresh()}
          />
        )}

        {tab === 'land' && <LandTrackerPanel />}

        {tab === 'advisor' && <AdvisorPanel userName={user.name} />}

        {tab === 'connect' && <ConnectPanel />}
      </main>

      {/* Mobile-first Bottom Thumb-Dock (Refero / Apple Wallet pattern) */}
      <nav className="mobile-dock" aria-label="Mobile navigation">
        {navItems.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`mobile-dock-btn ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
            aria-current={tab === item.key ? 'page' : undefined}
          >
            <span className="mobile-dock-icon">{item.icon}</span>
            <span className="mobile-dock-label">{item.label}</span>
          </button>
        ))}
      </nav>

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
