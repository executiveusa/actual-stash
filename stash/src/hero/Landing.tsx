import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LanguageToggle } from '../components/LanguageToggle';
import { api, type User } from '../api';
import { preloadIntro, setSoundEnabled, stopIntro, tryAutoplayIntro } from './sound';
import { STASH_SB, SB_LEAD, SCROLL_VH_DESKTOP, SCROLL_VH_MOBILE } from './journey';

gsap.registerPlugin(ScrollTrigger);

const JourneyScene = lazy(() =>
  import('./JourneyScene').then((m) => ({ default: m.JourneyScene }))
);

interface LandingProps {
  onAuthenticated: (user: User) => void;
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function canRunScene(): boolean {
  if (!hasWebGL()) return false;
  if (new URLSearchParams(window.location.search).get('3d') === '1') return true;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

// Wordless 5-stash scroll story -> floating Enchanted Forest glass PIN unlock ->
// 3D cabin door swings open, morpho flies into the 3D Saving Room -> Dashboard.
export function Landing({ onAuthenticated }: LandingProps) {
  const { t, i18n } = useTranslation();
  const es = i18n.language?.startsWith('es');
  const progress = useRef({ current: 0 });
  const entering = useRef({ current: false });
  const pendingUser = useRef<User | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);

  const [sound, setSound] = useState(false);
  const soundTouched = useRef(false);
  const [useFallback, setUseFallback] = useState(() => !canRunScene());
  const [webglOk] = useState(() => hasWebGL());

  // Floating glass PIN unlock overlay state
  const [showPinModal, setShowPinModal] = useState(false);
  const [pin, setPin] = useState('');
  const [name, setName] = useState(() => localStorage.getItem('stash_last_name') || 'Bambú');
  const [pinError, setPinError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [isEnteringRoom, setIsEnteringRoom] = useState(false);
  const [fadeOut, setFadeOut] = useState(false);

  const trackVh = window.innerWidth < 768 ? SCROLL_VH_MOBILE : SCROLL_VH_DESKTOP;

  useEffect(() => {
    if (useFallback || !wrapRef.current) return;
    const root = wrapRef.current;
    const ctx = gsap.context(() => {
      const dots = Array.from(root.querySelectorAll<HTMLElement>('.rail-coin'));
      ScrollTrigger.create({
        trigger: root.querySelector('.journey-track'),
        start: 'top top',
        end: 'bottom bottom',
        scrub: 0.8,
        onUpdate: (self) => {
          const p = self.progress;
          progress.current.current = p;
          root.style.setProperty('--journey-p', String(p));
          const sb = p + SB_LEAD;
          dots.forEach((d, i) => d.classList.toggle('on', sb >= STASH_SB[i]));
        },
      });
      gsap.fromTo(
        '.landing-hint',
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 1, delay: 0.6, ease: 'power2.out' }
      );
      gsap.to('.landing-hint', {
        autoAlpha: 0,
        ease: 'none',
        scrollTrigger: {
          trigger: root.querySelector('.journey-track'),
          start: 'top top',
          end: '+=140',
          scrub: true,
        },
      });
      gsap.fromTo(
        '.journey-cta',
        { autoAlpha: 0, y: 24 },
        {
          autoAlpha: 1,
          y: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: root.querySelector('.journey-track'),
            start: '93% bottom',
            end: '99% bottom',
            scrub: true,
          },
        }
      );
    }, wrapRef);
    return () => {
      ctx.revert();
      stopIntro();
    };
  }, [useFallback]);

  const toggleSound = () => {
    soundTouched.current = true;
    const next = !sound;
    setSound(next);
    setSoundEnabled(next);
  };

  // Preload music immediately, try autoplay right away, and fall back to the
  // earliest touch/scroll/click/key gesture so music starts with zero lag.
  useEffect(() => {
    if (useFallback) return;
    preloadIntro();
    let cancelled = false;
    void tryAutoplayIntro().then((ok) => {
      if (ok && !cancelled && !soundTouched.current) {
        soundTouched.current = true;
        setSound(true);
      }
    });
    const startOnFirstGesture = () => {
      if (soundTouched.current) return;
      soundTouched.current = true;
      setSound(true);
      setSoundEnabled(true);
    };
    window.addEventListener('pointerdown', startOnFirstGesture, { once: true, passive: true });
    window.addEventListener('touchstart', startOnFirstGesture, { once: true, passive: true });
    window.addEventListener('wheel', startOnFirstGesture, { once: true, passive: true });
    window.addEventListener('scroll', startOnFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', startOnFirstGesture, { once: true, passive: true });
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', startOnFirstGesture);
      window.removeEventListener('touchstart', startOnFirstGesture);
      window.removeEventListener('wheel', startOnFirstGesture);
      window.removeEventListener('scroll', startOnFirstGesture);
      window.removeEventListener('keydown', startOnFirstGesture);
    };
  }, [useFallback]);

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim() || !name.trim() || unlocking) return;
    setUnlocking(true);
    setPinError('');
    try {
      const inviteCode = new URLSearchParams(window.location.search).get('invite') || undefined;
      const { user } = await api.login(pin.trim(), name.trim(), inviteCode);
      localStorage.setItem('stash_last_name', user.name);
      pendingUser.current = user;
      setShowPinModal(false);

      if (useFallback) {
        onAuthenticated(user);
        return;
      }

      // Snap to the cabin finale if needed, then trigger the 3D door-open + butterfly-enter Saving Room animation!
      progress.current.current = 1;
      setIsEnteringRoom(true);
      entering.current.current = true;
    } catch {
      setPinError(t('app.incorrectPin') || 'Incorrect PIN');
      setPin('');
    } finally {
      setUnlocking(false);
    }
  };

  const handleEnterComplete = () => {
    setFadeOut(true);
    window.setTimeout(() => {
      if (pendingUser.current) {
        onAuthenticated(pendingUser.current);
      }
    }, 360);
  };

  const pinOverlay = showPinModal && (
    <div className="pin-glass-backdrop" onClick={() => !unlocking && setShowPinModal(false)}>
      <form
        className="pin-glass-card"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleUnlockSubmit}
      >
        <div className="pin-glass-kicker">{es ? 'ABRIR LA ALCANCÍA' : 'UNLOCK THE CABIN'}</div>
        <h2 className="pin-glass-title">{t('app.enterPin')}</h2>
        <input
          type="password"
          inputMode="numeric"
          value={pin}
          onChange={(e) => setPin(e.target.value.slice(0, 6))}
          placeholder="••••"
          autoFocus
          maxLength={6}
          className="pin-input"
        />
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('app.yourName')}
          className="note-input"
          style={{ marginTop: 12 }}
        />
        {pinError && <p className="error-message">{pinError}</p>}
        <button
          type="submit"
          className="landing-cta"
          style={{ width: '100%', marginTop: 16 }}
          disabled={!pin || !name.trim() || unlocking}
        >
          {unlocking ? '...' : t('app.enter')}
        </button>
      </form>
    </div>
  );

  if (useFallback) {
    return (
      <div className="landing landing-static">
        <img className="hero-fallback" src="/hero-fallback.png" alt={t('hero.fallbackAlt')} />
        <div className="landing-vignette" />
        <header className="landing-top">
          <span className="landing-wordmark">Stash</span>
          <div className="landing-top-actions">
            {webglOk && (
              <button type="button" className="sound-toggle" onClick={() => setUseFallback(false)}>
                {t('hero.play3d')}
              </button>
            )}
            <LanguageToggle />
          </div>
        </header>
        <button
          type="button"
          className="landing-cta journey-cta-static"
          onClick={() => setShowPinModal(true)}
        >
          {t('hero.openStash')}
        </button>
        {pinOverlay}
      </div>
    );
  }

  return (
    <div className={`landing ${fadeOut ? 'landing-entering-fade' : ''}`} ref={wrapRef}>
      <div className="landing-sticky">
        <Suspense fallback={<div className="hero-loading" />}>
          <JourneyScene
            progress={progress.current}
            entering={entering.current}
            onEnterComplete={handleEnterComplete}
          />
        </Suspense>
        <div className="landing-vignette" />
      </div>

      {!isEnteringRoom && (
        <>
          {/* Minimal icon-only sound toggle — zero words during the 3D journey */}
          <button
            type="button"
            className={`sound-icon-btn ${sound ? 'is-on' : 'sound-pulse'}`}
            onClick={toggleSound}
            aria-pressed={sound}
            aria-label={sound ? t('hero.soundOff') : t('hero.soundOn')}
          >
            {sound ? (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            )}
          </button>

          <div className="journey-rail" aria-hidden="true">
            <div className="rail-line" />
            {STASH_SB.map((_, i) => (
              <span key={i} className="rail-coin" />
            ))}
          </div>

          {/* Animated downward scroll arrow prompt — zero words */}
          <div className="landing-hint" aria-hidden="true">
            <svg
              className="scroll-arrow-svg"
              viewBox="0 0 36 52"
              width="36"
              height="52"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="18" y1="6" x2="18" y2="38" />
              <polyline points="8 28 18 39 28 28" />
              <polyline className="scroll-arrow-echo" points="11 38 18 46 25 38" />
            </svg>
          </div>

          {/* Wordless golden key icon appears once the magical cabin door opens */}
          <button
            type="button"
            className="journey-door-trigger journey-cta"
            onClick={() => setShowPinModal(true)}
            aria-label={t('hero.openStash')}
          >
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="8" cy="15" r="4" />
              <path d="M10.85 12.15 19 4" />
              <path d="m18 5 2 2" />
              <path d="m15 8 2 2" />
            </svg>
          </button>
        </>
      )}

      {pinOverlay}

      <div className="journey-track" style={{ height: `${trackVh}dvh` }} />
    </div>
  );
}
