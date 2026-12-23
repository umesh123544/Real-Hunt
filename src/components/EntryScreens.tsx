import React, { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { AvatarId, GAME_IMAGES } from '../types/game';
import { RealHuntLogo } from './RealHuntLogo';
import { GameArtwork } from './GameArtwork';
import { AVATAR_OPTIONS, AvatarBadge } from './AvatarBadge';
import { soundEngine } from '../lib/audio';
import { requestLandscapeFullscreen } from '../lib/orientation';

/* 1. Splash Screen */
export const SplashScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 950);
    return () => window.clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      onClick={onDone}
      className="fixed inset-0 flex cursor-pointer items-center justify-center bg-[#08090F] px-safe"
    >
      <div className="animate-screen-enter flex flex-col items-center text-center">
        <RealHuntLogo size="lg" showTagline />
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-[#1B1F30]">
          <div className="h-full w-full origin-left bg-gradient-to-r from-[#3B82F6] via-[#8B5CF6] to-[#F5B942] transition-transform duration-1000" />
        </div>
        <p className="mt-3 text-xs font-medium tracking-wide text-[#7E87A3]">
          Tap anywhere to continue · Best played in landscape
        </p>
      </div>
    </div>
  );
};

/* 2. Welcome Screen (Full-Viewport Game Shell) */
export const WelcomeScreen: React.FC<{
  hasProfile: boolean;
  onStart: () => void;
  onOpenGuide: () => void;
}> = ({ hasProfile, onStart, onOpenGuide }) => {
  return (
    <div className="relative flex min-h-dvh w-full flex-col justify-between overflow-x-hidden overflow-y-auto bg-[#08090F]">
      {/* Full-bleed twilight plaza key art backdrop */}
      <GameArtwork
        src={GAME_IMAGES.hero}
        alt="REAL HUNT golden treasure chest and sapphire diamond floating in twilight city plaza"
        className="absolute inset-0 h-full w-full object-cover object-center"
        fallbackTitle="REAL HUNT"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#08090F]/70 via-[#08090F]/35 to-[#08090F]" />
      <div className="absolute inset-0 bg-gradient-to-r from-[#08090F]/80 via-transparent to-[#08090F]/45" />

      {/* Top minimal brand row */}
      <div className="relative z-10 flex items-center justify-between px-safe pt-safe">
        <RealHuntLogo size="sm" />
        <button
          onClick={() => {
            soundEngine.unlock();
            soundEngine.playTap();
            onOpenGuide();
          }}
          className="min-h-[44px] px-3 text-xs font-semibold text-[#D1D5DB] transition-colors hover:text-white whitespace-nowrap shrink-0"
        >
          Setup Guide
        </button>
      </div>

      {/* Landscape-balanced focal lockup & primary CTA */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-end justify-between gap-6 px-safe pb-safe">
        <div className="max-w-xl animate-screen-enter pb-1 sm:pb-4">
          <p className="text-xs font-semibold tracking-wide text-[#FFD066]">
            Mobile Landscape 3D Adventure · Multiplayer Live
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold leading-[1.06] tracking-tight text-white [text-wrap:balance] sm:text-5xl lg:text-6xl">
            The Real World Is Your Playground.
          </h1>
          <p className="mt-2.5 max-w-lg text-xs leading-relaxed text-[#CBD2E6] sm:text-sm">
            Explore with your camera in wide landscape mode to hunt 3D gold coins, sapphire diamonds, vault keys, and royal chests.
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2 pb-1 sm:pb-4">
          <button
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTap();
              void requestLandscapeFullscreen();
              onStart();
            }}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#F5B942] px-7 text-sm font-bold text-[#08090F] transition-transform hover:bg-[#FFD066] active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <span>{hasProfile ? 'Enter Dashboard' : 'Start Playing'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
          <span className="hidden text-[11px] text-[#9CA6C2] sm:inline">
            Landscape optimized · Android Chrome ready
          </span>
        </div>
      </div>
    </div>
  );
};

/* 3. Player Name & Avatar Setup Screen */
export const PlayerSetupScreen: React.FC<{
  initialName: string;
  initialAvatar: AvatarId;
  onComplete: (username: string, avatarId: AvatarId) => void;
}> = ({ initialName, initialAvatar, onComplete }) => {
  const [name, setName] = useState(initialName);
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatar);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Please enter at least 2 characters for your hunter name.');
      return;
    }
    if (trimmed.length > 18) {
      setError('Keep your hunter name under 18 characters.');
      return;
    }
    setError(null);
    soundEngine.unlock();
    soundEngine.playTap();
    onComplete(trimmed, avatarId);
  };

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-[#08090F] landscape-shell">
      <div className="w-full max-w-3xl animate-screen-enter rounded-3xl border border-white/10 bg-[#111420] p-5 sm:p-7">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-center sm:gap-7">
          <div>
            <RealHuntLogo size="sm" />
            <h1 className="mt-4 font-display text-2xl font-bold text-white sm:text-3xl">
              Create Your Hunter
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#A8B0C8] sm:text-sm">
              Pick a name and emblem. Your progress saves locally and syncs in live multiplayer rooms.
            </p>

            <div className="mt-4">
              <label
                htmlFor="hunter-name"
                className="block text-xs font-semibold text-[#CBD2E6]"
              >
                Hunter Username
              </label>
              <input
                id="hunter-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="e.g. NovaSeeker"
                maxLength={18}
                autoFocus
                className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/12 bg-[#0B0D16] px-4 text-sm font-medium text-white placeholder-[#5C647E] outline-none transition-colors focus:border-[#F5B942]"
              />
              {error && (
                <p className="mt-1.5 text-xs font-medium text-[#FCA5A5]">{error}</p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div>
              <span className="block text-xs font-semibold text-[#CBD2E6]">
                Choose Avatar Style
              </span>
              <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-2">
                {AVATAR_OPTIONS.map((opt) => {
                  const selected = avatarId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setAvatarId(opt.id);
                      }}
                      className={`relative flex items-center gap-2 rounded-xl border p-2 transition-colors ${
                        selected
                          ? 'border-[#F5B942] bg-[#F5B942]/10'
                          : 'border-white/10 bg-[#0B0D16] hover:border-white/25'
                      }`}
                    >
                      <AvatarBadge avatarId={opt.id} size="sm" className="!h-9 !w-9 shrink-0" />
                      <span className="hidden text-xs font-medium text-[#E5E7EB] sm:inline">
                        {opt.label}
                      </span>
                      {selected && (
                        <span className="absolute right-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#F5B942] text-[#08090F]">
                          <Check className="h-3 w-3 stroke-[3]" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] text-sm font-bold text-[#08090F] transition-colors hover:bg-[#FFD066] active:scale-[0.98]"
            >
              <span>Save &amp; Enter Game</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
