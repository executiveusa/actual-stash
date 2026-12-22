import { useTranslation } from 'react-i18next';

function UsFlag() {
  return (
    <svg className="lang-flag-svg" viewBox="0 0 24 16" width="18" height="12" aria-hidden="true">
      <rect width="24" height="16" rx="2" fill="#B22234" />
      <rect y="2.46" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="4.92" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="7.38" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="9.84" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="12.3" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="14.76" width="24" height="1.24" fill="#FFFFFF" />
      <rect width="10.5" height="8.6" rx="1" fill="#3C3B6E" />
      <circle cx="2.5" cy="2.3" r="0.6" fill="#FFFFFF" />
      <circle cx="5.25" cy="2.3" r="0.6" fill="#FFFFFF" />
      <circle cx="8" cy="2.3" r="0.6" fill="#FFFFFF" />
      <circle cx="3.85" cy="4.3" r="0.6" fill="#FFFFFF" />
      <circle cx="6.6" cy="4.3" r="0.6" fill="#FFFFFF" />
      <circle cx="2.5" cy="6.3" r="0.6" fill="#FFFFFF" />
      <circle cx="5.25" cy="6.3" r="0.6" fill="#FFFFFF" />
      <circle cx="8" cy="6.3" r="0.6" fill="#FFFFFF" />
    </svg>
  );
}

function MxFlag() {
  return (
    <svg className="lang-flag-svg" viewBox="0 0 24 16" width="18" height="12" aria-hidden="true">
      <clipPath id="mx-clip">
        <rect width="24" height="16" rx="2" />
      </clipPath>
      <g clipPath="url(#mx-clip)">
        <rect width="8" height="16" fill="#006847" />
        <rect x="8" width="8" height="16" fill="#FFFFFF" />
        <rect x="16" width="8" height="16" fill="#CE1126" />
        <circle cx="12" cy="8" r="2.1" fill="#8C5A2B" />
        <circle cx="12" cy="7.7" r="1.1" fill="#4E7D34" />
      </g>
    </svg>
  );
}

export function LanguageToggle() {
  const { i18n } = useTranslation();
  const isSpanish = Boolean(i18n.language?.startsWith('es'));

  const setLang = (lang: 'en' | 'es') => {
    i18n.changeLanguage(lang);
    localStorage.setItem('stash-language', lang);
  };

  return (
    <div className="lang-flag-toggle" role="group" aria-label="Language / Idioma">
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`lang-flag-btn ${!isSpanish ? 'active' : ''}`}
        aria-pressed={!isSpanish}
        title="English"
      >
        <UsFlag />
        <span>EN</span>
      </button>
      <button
        type="button"
        onClick={() => setLang('es')}
        className={`lang-flag-btn ${isSpanish ? 'active' : ''}`}
        aria-pressed={isSpanish}
        title="Español (México)"
      >
        <MxFlag />
        <span>ES</span>
      </button>
    </div>
  );
}
