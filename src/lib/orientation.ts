/**
 * Safe landscape orientation lock and immersive Fullscreen API helpers for
 * Android Chrome / ColorOS / Samsung Internet with graceful fallbacks on
 * iOS Safari and desktop browsers.
 */

type OrientationLockable = {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
};

type WebkitDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type WebkitEl = HTMLElement & {
  webkitRequestFullscreen?: (options?: FullscreenOptions) => Promise<void> | void;
};

export function isPortraitPhoneViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return h > w && w <= 900;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document as WebkitDoc;
  return Boolean(d.fullscreenElement || d.webkitFullscreenElement);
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

export async function requestLandscapeFullscreen(): Promise<{
  fullscreen: boolean;
  locked: boolean;
}> {
  let fullscreen = isFullscreenActive();
  let locked = false;

  try {
    const el = document.documentElement as WebkitEl;
    if (!fullscreen) {
      if (typeof el.requestFullscreen === 'function') {
        try {
          await el.requestFullscreen({ navigationUI: 'hide' });
        } catch {
          // Some older browsers reject the options object
          await el.requestFullscreen();
        }
        fullscreen = true;
      } else if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        fullscreen = true;
      }
    }
  } catch {
    // Browser may require a direct user gesture or disallow fullscreen inside an iframe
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
