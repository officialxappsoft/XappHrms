'use client';
import { useEffect, useState } from 'react';

export default function SplashScreen({ onFinish }) {
  const [phase, setPhase] = useState('showing'); // 'showing' | 'fading' | 'done'

  useEffect(() => {
    try {
      if (sessionStorage.getItem('teamday_splash_seen') === '1') {
        setPhase('done');
        onFinish?.();
        return;
      }
      sessionStorage.setItem('teamday_splash_seen', '1');
    } catch {}

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = reducedMotion ? 450 : 1450;
    const fadeMs = reducedMotion ? 200 : 420;

    const fadeTimer = setTimeout(() => {
      setPhase('fading');
    }, holdMs);

    const doneTimer = setTimeout(() => {
      setPhase('done');
      onFinish?.();
    }, holdMs + fadeMs);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  function skipSplash() {
    if (phase !== 'showing') return;
    setPhase('fading');
    setTimeout(() => {
      setPhase('done');
      onFinish?.();
    }, 260);
  }

  if (phase === 'done') return null;

  return (
    <div
      className={`splash-overlay ${phase === 'fading' ? 'splash-fading' : ''}`}
      onClick={skipSplash}
      role="status"
      aria-label="Loading HealthxMart TeamDay"
    >
      <div className="splash-glow" aria-hidden="true" />
      <div className="splash-content">
        <div className="splash-logo-wrap">
          <img
            src="/icons/icon-192.png"
            alt="HealthxMart TeamDay"
            width={84}
            height={84}
            className="splash-logo"
          />
        </div>
        <h1 className="splash-title">HealthxMart TeamDay</h1>
        <p className="splash-subtitle">Internal Company Management Portal</p>
        <div className="splash-progress" aria-hidden="true">
          <div className="splash-progress-bar" />
        </div>
        <span className="splash-hint">Tap anywhere to continue</span>
      </div>
    </div>
  );
}
