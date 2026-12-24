import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../lib/audio';

interface PWAInstallButtonProps {
  variant?: 'topbar' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'topbar',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="rounded-xl border border-[#34D399]/30 bg-[#34D399]/10 px-3 py-2 text-xs font-medium text-[#6EE7B7]">
          CROSSHUNT is installed on this device.
        </div>
      );
    }
    return null;
  }

  const handleClick = async () => {
    soundEngine.playTap();
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  // In topbar, show whenever installable on Android/Desktop or on iOS Safari
  if (variant === 'topbar' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'topbar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label="Install CROSSHUNT app"
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#F5B942] px-3 text-xs font-extrabold text-[#08090F] transition-transform hover:bg-[#FFD066] active:scale-95 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Install</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] px-4 text-xs font-extrabold text-[#08090F] transition-colors hover:bg-[#FFD066]"
        >
          <Download className="h-4 w-4" />
          <span>
            {isInstallable
              ? 'Install CROSSHUNT App'
              : isIOS
              ? 'Install on iPhone / iPad'
              : 'How to Install App'}
          </span>
        </button>
      )}

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install CROSSHUNT"
          className="fixed inset-0 z-[90] flex items-center justify-center bg-[#08090F]/85 p-4 landscape-shell"
        >
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#111420] p-5 text-left shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="CROSSHUNT"
                  className="h-11 w-11 rounded-xl border border-[#F5B942]/40 object-cover"
                />
                <div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    Install CROSSHUNT
                  </h3>
                  <p className="text-[11px] text-[#9CA6C2]">
                    Full-screen landscape game app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#0B0D16] text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-xs leading-relaxed text-[#CBD2E6]">
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">1.</span>
                  <span>
                    Tap <Share className="inline h-3.5 w-3.5 text-[#60A5FA]" />{' '}
                    <strong className="text-white">Share</strong> in Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">2.</span>
                  <span>
                    Scroll down and tap <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">3.</span>
                  <span>
                    Open <strong className="text-white">CROSSHUNT</strong> from your Home Screen.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-xs leading-relaxed text-[#CBD2E6]">
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">1.</span>
                  <span>Open Chrome menu (<strong className="text-white">⋮</strong>) on your phone or browser bar.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">2.</span>
                  <span>Tap <strong className="text-white">Install app</strong> or <strong className="text-white">Add to Home screen</strong>.</span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="font-mono font-bold text-[#FFD066]">3.</span>
                  <span>Launch CROSSHUNT full-screen like a native game.</span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 min-h-[42px] w-full rounded-xl bg-[#1A1F31] text-xs font-bold text-white hover:bg-[#242B42]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-3 left-3 z-[80] inline-flex items-center gap-1.5 rounded-xl border border-[#F5B942]/45 bg-[#0B0D16]/95 px-3 py-1.5 text-[11px] font-semibold text-[#FFD066] shadow-lg pb-safe pl-safe">
      <WifiOff className="h-3.5 w-3.5" />
      <span>Offline — cached mode active</span>
    </div>
  );
};
