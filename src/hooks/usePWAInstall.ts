import { useCallback, useEffect, useState } from 'react';

const DISMISSED_SESSION_KEY = 'brotea_install_banner_dismissed';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt: () => Promise<void>;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isClassicIOS = /iPhone|iPad|iPod/i.test(ua);
  const isModernIPad =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1;
  return isClassicIOS || isModernIPad;
}

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }
  const hasTouch =
    window.navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;
  return window.innerWidth < 768 && hasTouch;
}

function readDismissedSession(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export interface PWAInstallState {
  isInstalled: boolean;
  isMobileDevice: boolean;
  isIOS: boolean;
  canPromptNatively: boolean;
  shouldShowBanner: boolean;
  promptInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  dismissBanner: () => void;
}

export function usePWAInstall(): PWAInstallState {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(detectMobileDevice);
  const [isIOS] = useState<boolean>(detectIOS);
  const [dismissed, setDismissed] = useState<boolean>(readDismissedSession);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleMediaChange = () => {
      setIsInstalled(detectStandalone());
    };

    const handleResize = () => {
      setIsMobileDevice(detectMobileDevice());
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('resize', handleResize);
    mediaQuery.addEventListener?.('change', handleMediaChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('resize', handleResize);
      mediaQuery.removeEventListener?.('change', handleMediaChange);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISSED_SESSION_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const promptInstall = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredPrompt) {
      return 'unavailable';
    }
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredPrompt]);

  const shouldShowBanner = isMobileDevice && !isInstalled && !dismissed;

  return {
    isInstalled,
    isMobileDevice,
    isIOS,
    canPromptNatively: Boolean(deferredPrompt),
    shouldShowBanner,
    promptInstall,
    dismissBanner,
  };
}
