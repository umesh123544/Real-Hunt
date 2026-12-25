import React, { useEffect, useState } from 'react';
import { RotateCw } from 'lucide-react';
import {
  isPortraitPhoneViewport,
  requestLandscapeFullscreen,
} from '../lib/orientation';
import { soundEngine } from '../lib/audio';

/**
 * Displays a rotate-device prompt on mobile portrait viewports while letting
 * Android Chrome users tap once to enter Fullscreen + Landscape lock.
 * Provides a clean dismiss option so unsupported browsers are never locked out.
 */
export const LandscapeGuard: React.FC = () => {
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    isPortraitPhoneViewport()
  );
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const check = () => {
      const portrait = isPortraitPhoneViewport();
      setIsPortrait(portrait);
      if (!portrait) {
        setDismissed(false);
      }
    };
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!isPortrait || dismissed) return null;

  const handleLock = async () => {
    soundEngine.unlock();
    soundEngine.playTap();
    await requestLandscapeFullscreen();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rotate device to landscape"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-y-auto bg-[#08090F]/96 landscape-shell text-center"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[#F5B942]/35 bg-[#111420] p-6 sm:p-7">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#F5B942]/15 text-[#FFD066]">
          <RotateCw className="h-8 w-8" />
        </div>

        <h2 className="mt-5 font-display text-2xl font-bold text-white">
          Rotate to Landscape
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#A8B0C8]">
          Built for wide landscape play. Turn your phone sideways for the full camera arena, guns, and thumb controls.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => void handleLock()}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] hover:bg-[#FFD066]"
          >
            <RotateCw className="h-4 w-4" />
            <span>Switch to Landscape</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setDismissed(true);
            }}
            className="min-h-[44px] w-full rounded-xl border border-white/12 text-xs font-medium text-[#9CA6C2] hover:text-white"
          >
            Continue in Portrait Anyway
          </button>
        </div>
      </div>
    </div>
  );
};
