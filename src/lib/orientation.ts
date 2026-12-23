/**
 * Safe landscape orientation lock and Fullscreen API helpers for Android Chrome
 * and graceful fallbacks on iOS Safari / desktop browsers.
 */

type OrientationLockable = {
  lock?: (orientation: 'landscape' | 'landscape-primary' | 'any') => Promise<void>;
  unlock?: () => void;
};

export function isPortraitPhoneViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  return h > w && w <= 900;
}

export function supportsOrientationLock(): boolean {
  if (typeof screen === 'undefined' || !screen.orientation) return false;
  return typeof (screen.orientation as OrientationLockable).lock === 'function';
}

export async function requestLandscapeFullscreen(): Promise<{
  fullscreen: boolean;
  locked: boolean;
}> {
  let fullscreen = false;
  let locked = false;

  try {
    const el = document.documentElement;
    if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen();
      fullscreen = true;
    } else if (document.fullscreenElement) {
      fullscreen = true;
    }
  } catch {
    // Browser may require a direct user gesture or disallow fullscreen in iframe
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
    if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
      await document.exitFullscreen();
    }
  } catch {
    // ignore
  }
}
