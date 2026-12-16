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
    <header className="header">
      <div className="header-left">
        <a href="/" className="stash-brand" aria-label="Stash">
          <svg className="stash-svg-mark" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2" y="4" width="20" height="16" rx="4" stroke="currentColor" strokeWidth="1.7" />
            <path d="M2.5 8.5L12 14L21.5 8.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 14V20" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.4" />
          </svg>
          <span className="stash-brand-text">Stash</span>
        </a>
        <span className="header-subtitle">{t('app.subtitle')}</span>
      </div>
      <div className="header-right">
        <LanguageToggle />
        <div className="user-info">
          <span className="user-avatar-mono">{initial}</span>
          <span className="user-name">{user.name}</span>
        </div>
        <button onClick={onLogout} className="btn-signout">
          {t('app.signOut')}
        </button>
      </div>
    </header>
  );
}
