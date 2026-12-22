import { useTranslation } from 'react-i18next';
import { LanguageToggle } from './LanguageToggle';
import { type User } from '../api';

interface HeaderProps {
  user: User;
  onLogout: () => void;
}

export function Header({ user, onLogout }: HeaderProps) {
  const { t } = useTranslation();
  const initial = (user.name || 'S').trim().charAt(0).toUpperCase();

  return (
    <header className="header stash-topbar">
      <div className="header-left">
        <a href="/" className="stash-brand" aria-label="Stash">
          <svg className="stash-svg-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="4" stroke="currentColor" strokeWidth="1.7" />
            <path d="M2.5 8.5L12 14L21.5 8.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 14V20" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.4" />
          </svg>
          <span className="stash-brand-text">Stash</span>
        </a>
      </div>
      <div className="header-right">
        <LanguageToggle />
        <span className="user-avatar-mono" title={user.name}>
          {initial}
        </span>
        <button type="button" onClick={onLogout} className="btn-signout-icon" aria-label={t('app.signOut')} title={t('app.signOut')}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        </button>
      </div>
    </header>
  );
}
