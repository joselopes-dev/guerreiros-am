import { useCallback, useEffect, useState } from 'react';

type FullscreenDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'landscape-secondary') => Promise<void>;
};

export function useMobileFullscreen() {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  const checkFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return false;
    const doc = document as FullscreenDoc;
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const updateState = () => {
      const nativeFs = checkFullscreen();
      setIsFullscreen(nativeFs);
      const standaloneMatch =
        window.matchMedia('(display-mode: fullscreen)').matches ||
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
      setIsStandalone(!nativeFs && standaloneMatch);
    };

    updateState();
    document.addEventListener('fullscreenchange', updateState);
    document.addEventListener('webkitfullscreenchange', updateState);
    window.addEventListener('resize', updateState);

    return () => {
      document.removeEventListener('fullscreenchange', updateState);
      document.removeEventListener('webkitfullscreenchange', updateState);
      window.removeEventListener('resize', updateState);
    };
  }, [checkFullscreen]);

  const enterFullscreen = useCallback(async (): Promise<boolean> => {
    if (typeof document === 'undefined') return false;
    const doc = document as FullscreenDoc;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return true;

    const el = document.documentElement as FullscreenEl;
    let entered = false;

    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
        entered = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        entered = true;
      }
    } catch {
      entered = false;
    }

    try {
      const orientation = window.screen?.orientation as LockableOrientation | undefined;
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
      }
    } catch {
      // Orientation lock unsupported or disallowed in current context
    }

    return entered;
  }, []);

  const exitFullscreen = useCallback(async (): Promise<void> => {
    if (typeof document === 'undefined') return;
    const doc = document as FullscreenDoc;
    try {
      if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
        await doc.exitFullscreen();
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // ignore exit failure
    }
  }, []);

  const toggleFullscreen = useCallback(async (): Promise<void> => {
    if (checkFullscreen()) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [checkFullscreen, enterFullscreen, exitFullscreen]);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.documentElement.requestFullscreen ||
        (document.documentElement as FullscreenEl).webkitRequestFullscreen
    );

  return {
    isFullscreen: isFullscreen || isStandalone,
    isNativeFullscreen: isFullscreen,
    isStandalone,
    fullscreenSupported,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
