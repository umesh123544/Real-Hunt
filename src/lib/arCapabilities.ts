import { ArCapabilityReport } from '../types/game';

/**
 * Probes real browser camera & WebXR AR support honestly.
 * Never simulates ARCore support on unsupported browsers.
 */
export async function probeArCapabilities(): Promise<ArCapabilityReport> {
  const isSecureContext =
    typeof window !== 'undefined' &&
    (window.isSecureContext ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1');

  const hasCameraApi =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  let cameraCount = 0;
  if (hasCameraApi && navigator.mediaDevices.enumerateDevices) {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      cameraCount = devices.filter((d) => d.kind === 'videoinput').length;
    } catch {
      cameraCount = 0;
    }
  }

  let supportsWebXrAr = false;
  let checkedWebXr = false;

  const navWithXr = navigator as Navigator & {
    xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
  };

  if (navWithXr.xr && typeof navWithXr.xr.isSessionSupported === 'function') {
    checkedWebXr = true;
    try {
      supportsWebXrAr = await navWithXr.xr.isSessionSupported('immersive-ar');
    } catch {
      supportsWebXrAr = false;
    }
  }

  let note =
    'Using Camera Overlay 3D Mode. Virtual treasures float over your camera feed without physical surface anchoring.';
  if (!isSecureContext) {
    note =
      'Live camera requires HTTPS (or localhost). You can still play immediately in Studio Preview Mode.';
  } else if (!hasCameraApi) {
    note =
      'This browser does not expose camera access. You can still play in interactive Studio Preview Mode.';
  } else if (supportsWebXrAr) {
    note =
      'Your device reports WebXR AR support (planned for Phase 6). Currently running Camera Overlay 3D Mode.';
  }

  return {
    isSecureContext,
    hasCameraApi,
    supportsWebXrAr,
    checkedWebXr,
    cameraCount,
    note,
  };
}
