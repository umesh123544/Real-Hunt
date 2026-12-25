/**
 * Safe landscape orientation lock and immersive Fullscreen API helpers for
 * Android Chrome / ColorOS / Samsung Internet / WebViews with graceful fallbacks.
 */

type OrientationLockable = {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
};

type WebkitDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
  mozRequestFullScreen?: () => Promise<void> | void;
  msRequestFullscreen?: () => Promise<void> | void;
};

export function isPortraitPhoneViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth && window.innerWidth <= 900;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document as WebkitDoc;
  return Boolean(
    d.fullscreenElement ||
      d.webkitFullscreenElement ||
      d.mozFullScreenElement ||
      d.msFullscreenElement
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((window.navigator as { standalone?: boolean }).standalone)
  );
}

export function supportsOrientationLock(): boolean {
  if (typeof screen === 'undefined' || !screen.orientation) return false;
  return typeof (screen.orientation as OrientationLockable).lock === 'function';
}

async function tryRequestOnElement(el: FullscreenEl | null): Promise<boolean> {
  if (!el) return false;
  try {
    if (typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await el.requestFullscreen();
      }
      return isFullscreenActive();
    }
    if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
      return isFullscreenActive();
    }
    if (typeof el.mozRequestFullScreen === 'function') {
      await el.mozRequestFullScreen();
      return isFullscreenActive();
    }
    if (typeof el.msRequestFullscreen === 'function') {
      await el.msRequestFullscreen();
      return isFullscreenActive();
    }
  } catch {
    // Disallowed without gesture or blocked by iframe/WebView policy
  }
  return false;
}

export async function requestLandscapeFullscreen(): Promise<{
  fullscreen: boolean;
  locked: boolean;
}> {
  let fullscreen = isFullscreenActive();
  let locked = false;

  if (!fullscreen) {
    // Try documentElement first; fallback to document.body for Android WebViews that reject root
    fullscreen = await tryRequestOnElement(document.documentElement as FullscreenEl);
    if (!fullscreen) {
      fullscreen = await tryRequestOnElement(document.body as FullscreenEl);
    }
  }

  try {
    const orientation = screen.orientation as OrientationLockable | undefined;
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
      locked = true;
    }
  } catch {
    // Unsupported or disallowed outside fullscreen on this browser
  }

  return { fullscreen, locked };
}

export async function exitFullscreenSafely(): Promise<void> {
  try {
    const orientation = screen.orientation as OrientationLockable | undefined;
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // ignore
  }
  try {
    const d = document as WebkitDoc;
    if (d.fullscreenElement && typeof d.exitFullscreen === 'function') {
      await d.exitFullscreen();
    } else if (d.webkitFullscreenElement && typeof d.webkitExitFullscreen === 'function') {
      await d.webkitExitFullscreen();
    }
  } catch {
    // ignore
  }
}
