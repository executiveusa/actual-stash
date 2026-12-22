import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type Category } from '../api';

interface TransactionModalProps {
  category: Category;
  type: 'deposit' | 'withdrawal';
  onConfirm: (amount: number, note: string) => void;
  onCancel: () => void;
}

const QUICK_AMOUNTS = [25, 50, 100, 250, 500];

export function TransactionModal({ category, type, onConfirm, onCancel }: TransactionModalProps) {
  const { t, i18n } = useTranslation();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const isSpanish = i18n.language?.startsWith('es');
  const displayName = isSpanish ? category.nameEs : category.name;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (num > 0) {
      onConfirm(num, note);
    }
  };

  const isDeposit = type === 'deposit';

  return (
    <div className="sheet-backdrop" onClick={onCancel} role="dialog" aria-modal="true">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" aria-hidden="true" />

        <div className="sheet-header">
          <div className="sheet-title-wrap">
            <span className="envelope-swatch" style={{ background: category.color }} aria-hidden="true" />
            <div>
              <h2 className="sheet-title">{displayName}</h2>
              <div className="sheet-sub">
                {t('app.total')}: <strong>${category.amount.toLocaleString()}</strong>
              </div>
            </div>
          </div>
          <button type="button" className="sheet-close" onClick={onCancel} aria-label={t('actions.cancel')}>
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <line x1="4" y1="4" x2="12" y2="12" />
              <line x1="12" y1="4" x2="4" y2="12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="sheet-amount-box">
            <span className="sheet-currency">$</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              autoFocus
              className="sheet-amount-input"
            />
          </div>

          <div className="sheet-chips" role="group" aria-label="Quick amounts">
            {QUICK_AMOUNTS.map((val) => (
              <button
                key={val}
                type="button"
                className={`sheet-chip ${Number(amount) === val ? 'active' : ''}`}
                onClick={() => setAmount(String(val))}
              >
                ${val}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              isDeposit
                ? isSpanish ? 'Nota opcional (nómina, bono...)' : 'Optional note (paycheck, transfer...)'
                : isSpanish ? 'Nota opcional (renta, súper...)' : 'Optional note (rent, groceries...)'
            }
            className="sheet-note-input"
          />

          <button
            type="submit"
            className={`sheet-submit ${isDeposit ? 'is-deposit' : 'is-withdrawal'}`}
            disabled={!amount || parseFloat(amount) <= 0}
          >
            {isDeposit ? `+ ${t('actions.add')}` : `− ${t('actions.remove')}`}
            {amount && parseFloat(amount) > 0 ? ` $${Number(amount).toLocaleString()}` : ''}
          </button>
        </form>
      </div>
    </div>
  );
}
