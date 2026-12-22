import { useTranslation } from 'react-i18next';
import { type Transaction, type Category } from '../api';

interface TransactionHistoryProps {
  transactions: Transaction[];
  categories: Category[];
}

export function TransactionHistory({ transactions, categories }: TransactionHistoryProps) {
  const { t, i18n } = useTranslation();
  const isSpanish = i18n.language?.startsWith('es');
  const recent = transactions.slice(0, 12);

  const getCategory = (id: string) => categories.find((c) => c.id === id);

  if (recent.length === 0) {
    return (
      <section className="activity-section">
        <div className="list-section-head">
          <h2 className="list-section-title">{t('history.title')}</h2>
        </div>
        <div className="inset-list">
          <p className="history-empty-row">{t('history.noTransactions')}</p>
        </div>
      </section>
    );
  }

  return (
    <section className="activity-section">
      <div className="list-section-head">
        <h2 className="list-section-title">{t('history.title')}</h2>
        <span className="list-section-count">{recent.length}</span>
      </div>
      <div className="inset-list">
        {recent.map((tx) => {
          const isDeposit = tx.type === 'deposit';
          const cat = getCategory(tx.categoryId);
          const catName = cat ? (isSpanish ? cat.nameEs : cat.name) : tx.categoryId;
          const date = new Date(tx.date);
          const formatted = date.toLocaleString(isSpanish ? 'es-MX' : 'en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          });

          return (
            <div key={tx.id} className="activity-row">
              <span
                className="envelope-swatch"
                style={{ background: cat?.color || '#71717a' }}
                aria-hidden="true"
              />
              <div className="activity-meta">
                <div className="activity-primary">
                  <span className="activity-cat">{catName}</span>
                  {tx.note && <span className="activity-note">· {tx.note}</span>}
                </div>
                <div className="activity-sub">
                  {tx.userName} · {formatted}
                </div>
              </div>
              <span className={`activity-amount ${isDeposit ? 'positive' : 'negative'}`}>
                {isDeposit ? '+' : '−'}${tx.amount.toLocaleString()}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
