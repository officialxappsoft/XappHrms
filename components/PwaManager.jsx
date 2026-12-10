'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

const PwaContext = createContext({
  canInstall: false,
  isStandalone: false,
  isIosSafari: false,
  promptInstall: async () => false,
});

export function usePwaInstall() {
  return useContext(PwaContext);
}

export default function PwaManager({ children, showBanner = true }) {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIosSafari, setIsIosSafari] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true;
    setIsStandalone(Boolean(standalone));

    const ua = window.navigator.userAgent || '';
    const isIos = /iphone|ipad|ipod/i.test(ua);
    const isCriOS = /crios|fxios|edgios/i.test(ua);
    setIsIosSafari(isIos && !isCriOS && !standalone);

    try {
      if (sessionStorage.getItem('teamday_install_dismissed') === '1') {
        setDismissed(true);
      }
    } catch {}

    if (typeof window !== 'undefined' && 'caches' in window) {
      caches
        .keys()
        .then((keys) =>
          keys
            .filter((k) => k === 'teamday-pwa-v1')
            .forEach((k) => caches.delete(k))
        )
        .catch(() => {});
    }

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    }

    function onBeforeInstallPrompt(e) {
      e.preventDefault();
      setDeferredPrompt(e);
    }

    function onAppInstalled() {
      setDeferredPrompt(null);
      setIsStandalone(true);
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return false;
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
    setDeferredPrompt(null);
    return choice?.outcome === 'accepted';
  }, [deferredPrompt]);

  function dismissBanner() {
    setDismissed(true);
    try {
      sessionStorage.setItem('teamday_install_dismissed', '1');
    } catch {}
  }

  const canInstall = Boolean(deferredPrompt) && !isStandalone;
  const shouldShowFloatingBanner = showBanner && !isStandalone && !dismissed && (canInstall || isIosSafari);

  return (
    <PwaContext.Provider value={{ canInstall, isStandalone, isIosSafari, promptInstall }}>
      {children}

      {shouldShowFloatingBanner && (
        <div className="pwa-banner" role="region" aria-label="Install TeamDay App">
          <img
            src="/icons/icon-192.png"
            alt="TeamDay icon"
            width={40}
            height={40}
            className="pwa-banner-icon"
          />
          <div className="pwa-banner-text">
            <div className="pwa-banner-title">Install HealthxMart TeamDay</div>
            <div className="pwa-banner-sub">
              {canInstall ? (
                'Save app icon to your phone home screen for instant access.'
              ) : (
                <>
                  Tap <Share size={12} style={{ display: 'inline', verticalAlign: '-1px' }} />{' '}
                  <strong>Share</strong> then <strong>Add to Home Screen</strong>.
                </>
              )}
            </div>
          </div>
          {canInstall && (
            <button type="button" className="btn pwa-banner-btn" onClick={promptInstall}>
              <Download size={14} />
              Install
            </button>
          )}
          <button
            type="button"
            className="pwa-banner-close"
            onClick={dismissBanner}
            aria-label="Dismiss install prompt"
          >
            <X size={16} />
          </button>
        </div>
      )}
    </PwaContext.Provider>
  );
}
