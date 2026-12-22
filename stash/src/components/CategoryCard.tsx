import { useTranslation } from 'react-i18next';
import { type Category } from '../api';

interface CategoryCardProps {
  category: Category;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}

export function CategoryCard({ category, onAdd, onRemove }: CategoryCardProps) {
  const { t, i18n } = useTranslation();
  const isSpanish = i18n.language?.startsWith('es');
  const displayName = isSpanish ? category.nameEs : category.name;

  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(category.amount);

  const target = category.targetAmount && category.targetAmount > 0 ? category.targetAmount : 1500;
  const pct = Math.min(100, Math.round((category.amount / target) * 100));

  return (
    <div className="envelope-row" role="listitem">
      <button
        type="button"
        className="envelope-row-main"
        onClick={() => onAdd(category.id)}
        aria-label={`${displayName}: ${formatted}`}
      >
        <span
          className="envelope-swatch"
          style={{ background: category.color }}
          aria-hidden="true"
        />
        <div className="envelope-info">
          <div className="envelope-title-line">
            <span className="envelope-name">{displayName}</span>
            <span className="envelope-pct">{pct}%</span>
          </div>
          <div className="envelope-bar-track" aria-hidden="true">
            <div
              className="envelope-bar-fill"
              style={{ width: `${pct}%`, background: category.color }}
            />
          </div>
        </div>
        <div className="envelope-amount">{formatted}</div>
      </button>

      <div className="envelope-quick-actions">
        <button
          type="button"
          className="row-action-btn row-action-remove"
          onClick={() => onRemove(category.id)}
          aria-label={`${t('actions.remove')} — ${displayName}`}
          title={t('actions.remove')}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3.5" y1="8" x2="12.5" y2="8" />
          </svg>
        </button>
        <button
          type="button"
          className="row-action-btn row-action-add"
          onClick={() => onAdd(category.id)}
          aria-label={`${t('actions.add')} — ${displayName}`}
          title={t('actions.add')}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="8" y1="3.5" x2="8" y2="12.5" />
            <line x1="3.5" y1="8" x2="12.5" y2="8" />
          </svg>
        </button>
      </div>
    </div>
  );
}
