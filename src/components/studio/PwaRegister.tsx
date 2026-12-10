'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isStandalone: boolean;
  promptInstall: () => Promise<void>;
  installDismissed: boolean;
  dismissInstall: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  canInstall: false,
  isStandalone: false,
  promptInstall: async () => undefined,
  installDismissed: false,
  dismissInstall: () => undefined,
});

export function usePwa() {
  return useContext(PwaContext);
}

export function PwaRegister() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [installDismissed, setInstallDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Register the service worker
    if ('serviceWorker' in navigator) {
      const register = () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
          console.warn('SW registration failed', err);
        });
      };
      if (document.readyState === 'complete') {
        register();
      } else {
        window.addEventListener('load', register, { once: true });
        return () => window.removeEventListener('load', register);
      }
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Only show if the user hasn't dismissed it in this session
      setInstallDismissed(sessionStorage.getItem('pdfstudio_install_dismissed') === '1');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);

    const standaloneCheck = () => {
      const standalone =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsStandalone(standalone);
    };
    standaloneCheck();
    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    mediaQuery.addEventListener?.('change', standaloneCheck);

    // Pre-seed dismissal state for platforms that never fire beforeinstallprompt
    if (sessionStorage.getItem('pdfstudio_install_dismissed') !== '1') {
      setInstallDismissed(false);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      mediaQuery.removeEventListener?.('change', standaloneCheck);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallDismissed(true);
    }
    setDeferredPrompt(null);
  }, [deferredPrompt]);

  const dismissInstall = useCallback(() => {
    setInstallDismissed(true);
    try {
      sessionStorage.setItem('pdfstudio_install_dismissed', '1');
    } catch {
      // sessionStorage unavailable (private mode) — session-only dismissal
    }
  }, []);

  const value: PwaContextValue = {
    canInstall: Boolean(deferredPrompt),
    isStandalone,
    promptInstall,
    installDismissed,
    dismissInstall,
  };

  return <PwaContext.Provider value={value}>{null}</PwaContext.Provider>;
}

export function InstallAppPill() {
  const { canInstall, isStandalone, promptInstall, installDismissed, dismissInstall } =
    usePwa();
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = window.navigator.userAgent.toLowerCase();
    const iosSafari =
      /iphone|ipad|ipod/.test(ua) ||
      (ua.includes('macintosh') && 'ontouchend' in document);
    setIsIos(iosSafari && !window.matchMedia('(display-mode: standalone)').matches);
  }, []);

  if (isStandalone || installDismissed) return null;

  if (canInstall) {
    return (
      <button
        type="button"
        onClick={promptInstall}
        className="liquid-card glass-alabaster tactile-press h-10 pl-2.5 pr-3.5 rounded-full flex items-center gap-2 text-[#141416] text-xs font-extrabold cursor-pointer"
      >
        <span className="w-6 h-6 rounded-full bg-[#141416] text-white flex items-center justify-center text-[14px] leading-none">
          ↓
        </span>
        <span>Install App</span>
        <span
          role="button"
          tabIndex={-1}
          aria-label="Dismiss install prompt"
          onClick={(e) => {
            e.stopPropagation();
            dismissInstall();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation();
              dismissInstall();
            }
          }}
          className="w-5 h-5 rounded-full bg-[#141416]/10 hover:bg-[#141416]/20 flex items-center justify-center text-[10px] leading-none cursor-pointer"
        >
          ✕
        </span>
      </button>
    );
  }

  if (isIos) {
    return (
      <button
        type="button"
        onClick={dismissInstall}
        className="liquid-card glass-alabaster tactile-press h-10 pl-2.5 pr-3.5 rounded-full flex items-center gap-2 text-[#141416] text-xs font-extrabold cursor-pointer"
        title="Install: tap the Share button, then Add to Home Screen"
      >
        <span className="w-6 h-6 rounded-full bg-[#141416] text-white flex items-center justify-center text-[14px] leading-none">
          ↓
        </span>
        <span>Install App</span>
      </button>
    );
  }

  return null;
}

export function IosInstallTip() {
  const { isStandalone, installDismissed } = usePwa();
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(
      (/iphone|ipad|ipod/.test(ua) ||
        (ua.includes('macintosh') && 'ontouchend' in document)) &&
        !window.matchMedia('(display-mode: standalone)').matches
    );
  }, []);

  if (!isIos || isStandalone || installDismissed) return null;

  return (
    <div className="rounded-[20px] px-4 py-3 bg-[#6C5CE7]/10 border border-[#6C5CE7]/25 flex items-center gap-2.5 text-[#141416] text-xs font-semibold">
      <span className="text-base leading-none">👆</span>
      <span>
        To install PDF Studio on iOS: tap the <strong>Share</strong> button, then choose{' '}
        <strong>Add to Home Screen</strong>. It then runs fullscreen like a native app.
      </span>
    </div>
  );
}
