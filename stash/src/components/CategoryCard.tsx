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
    <div className="category-card notion-card">
      <div className="card-header">
        <span className="card-dot" style={{ background: category.color }} aria-hidden="true" />
        <span className="card-name">{displayName}</span>
        <span className="card-pct">{pct}%</span>
      </div>
      <div className="card-amount">{formatted}</div>
      <div className="progress-track" aria-hidden="true">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
      <div className="card-actions">
        <button type="button" className="btn-add" onClick={() => onAdd(category.id)}>
          + {t('actions.add')}
        </button>
        <button type="button" className="btn-remove" onClick={() => onRemove(category.id)}>
          − {t('actions.remove')}
        </button>
      </div>
    </div>
  );
}
