import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Coins,
  Play,
  Settings,
  ShoppingBag,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DIFFICULTY_CONFIGS,
  DifficultyLevel,
  GAME_IMAGES,
  GameMode,
  GameSettings,
  PlayerProfile,
} from '../types/game';
import { GameArtwork } from './GameArtwork';
import { AvatarBadge } from './AvatarBadge';
import { PWAInstallButton } from './PWAInstallButton';
import { soundEngine } from '../lib/audio';
import { requestLandscapeFullscreen } from '../lib/orientation';

interface GameSlideConfig {
  id: GameMode;
  railLabel: string;
  kicker: string;
  title: string;
  meta: string;
  tagline: string;
  image: string;
  accent: string;
  ctaBg: string;
  ctaText: string;
  primaryLabel: string;
  isMultiplayer: boolean;
}

const GAME_SLIDES: GameSlideConfig[] = [
  {
    id: GameMode.PvpBattle,
    railLabel: 'Battle Ground',
    kicker: 'Battle Ground · Camera Shooter',
    title: 'Battle Ground',
    meta: '1v1 · 2v2 · 4v4 · Solo Zombies',
    tagline: 'Play Solo against attacking zombies on live camera, or host a 1v1, 2v2, or 4v4 squad Battle Ground match.',
    image: GAME_IMAGES.modePvpBattle,
    accent: '#EF4444',
    ctaBg: '#EF4444',
    ctaText: '#FFFFFF',
    primaryLabel: 'Host Match',
    isMultiplayer: true,
  },
  {
    id: GameMode.RealHunt,
    railLabel: 'Real Hunt',
    kicker: 'Solo Camera Hunt',
    title: 'Real Hunt',
    meta: 'Live Object Scan · Hidden Keys · Royal Chest',
    tagline: 'Sweep real objects around you to uncover secret keys and unlock the treasure box.',
    image: GAME_IMAGES.modeRealHunt,
    accent: '#F5B942',
    ctaBg: '#F5B942',
    ctaText: '#08090F',
    primaryLabel: 'Play Now',
    isMultiplayer: false,
  },
  {
    id: GameMode.HideSeek,
    railLabel: 'Hide & Seek',
    kicker: '1v1 Real Objects',
    title: 'Hide & Seek',
    meta: 'Live Detection · Clues · Role Swap',
    tagline: 'Hide treasure inside a real object seen by your camera while your friend hunts it down.',
    image: GAME_IMAGES.modeHideSeek,
    accent: '#A78BFA',
    ctaBg: '#8B5CF6',
    ctaText: '#FFFFFF',
    primaryLabel: 'Create Room',
    isMultiplayer: true,
  },
  {
    id: GameMode.FriendBattle,
    railLabel: 'Treasure Race',
    kicker: '2–4 Player Race',
    title: 'Treasure Race',
    meta: 'Shared World · Live Leaderboard · 120s',
    tagline: 'Join friends in one synced match and race to collect every floating treasure first.',
    image: GAME_IMAGES.modeFriendBattle,
    accent: '#60A5FA',
    ctaBg: '#3B82F6',
    ctaText: '#FFFFFF',
    primaryLabel: 'Create Room',
    isMultiplayer: true,
  },
];

interface GameLauncherScreenProps {
  profile: PlayerProfile;
  settings: GameSettings;
  selectedDifficulty: DifficultyLevel;
  onSelectDifficulty: (diff: DifficultyLevel) => void;
  onPlaySolo: (mode: GameMode) => void;
  onPlayZombieSolo: () => void;
  onCreateRoom: (mode: GameMode) => void;
  onJoinRoom: () => void;
  onOpenScoreboard: () => void;
  onOpenShop: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

export const GameLauncherScreen: React.FC<GameLauncherScreenProps> = ({
  profile,
  settings,
  selectedDifficulty,
  onSelectDifficulty,
  onPlaySolo,
  onPlayZombieSolo,
  onCreateRoom,
  onJoinRoom,
  onOpenScoreboard,
  onOpenShop,
  onOpenProfile,
  onOpenSettings,
  onToggleMute,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const goToSlide = useCallback((nextIndex: number) => {
    const clamped = Math.max(0, Math.min(GAME_SLIDES.length - 1, nextIndex));
    setActiveIndex(clamped);
    soundEngine.playTap();
    if (trackRef.current) {
      trackRef.current.scrollTo({
        left: clamped * trackRef.current.clientWidth,
        behavior: 'smooth',
      });
    }
  }, []);

  const handleScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    const clamped = Math.max(0, Math.min(GAME_SLIDES.length - 1, idx));
    setActiveIndex((prev) => (prev !== clamped ? clamped : prev));
  }, []);

  // Keyboard navigation (Left/Right slide, Enter launches active game)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        goToSlide(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        goToSlide(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, goToSlide]);

  // Keep slide aligned on orientation/resize
  useEffect(() => {
    const onResize = () => {
      if (trackRef.current) {
        trackRef.current.scrollTo({
          left: activeIndex * trackRef.current.clientWidth,
          behavior: 'auto',
        });
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeIndex]);

  const currentSlide = GAME_SLIDES[activeIndex];

  return (
    <div className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#08090F] select-none">
      {/* FULL-SCREEN SWIPEABLE HORIZONTAL CAROUSEL */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden scroll-smooth"
      >
        {GAME_SLIDES.map((slide, index) => {
          const isActive = index === activeIndex;
          return (
            <section
              key={slide.id}
              aria-label={slide.title}
              className="relative h-full w-screen shrink-0 snap-center snap-always overflow-hidden"
            >
              {/* Full-bleed AAA Key Art Backdrop */}
              <GameArtwork
                src={slide.image}
                alt={slide.title}
                className={`absolute inset-0 h-full w-full object-cover object-center transition-transform duration-700 ${
                  isActive ? 'scale-[1.03]' : 'scale-100'
                }`}
                fallbackTitle={slide.title}
              />

              {/* Cinematic directional readability vignettes */}
              <div className="absolute inset-0 bg-gradient-to-t from-[#08090F] via-[#08090F]/28 to-[#08090F]/68" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#08090F]/92 via-[#08090F]/40 to-[#08090F]/25" />

              {/* Subtle bottom ambient accent glow matching game mode */}
              <div
                style={{
                  background: `radial-gradient(60% 40% at 24% 88%, ${slide.accent}24 0%, transparent 72%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />

              {/* Slide Content Anchored Bottom-Left & Action Right with guaranteed header/rail clearance */}
              <div className="relative z-10 flex h-full w-full flex-col justify-end pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.75rem))] pb-[max(3.75rem,calc(env(safe-area-inset-bottom)+3.25rem))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))] sm:px-12 sm:pb-16">
                <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="max-w-xl">
                    <p
                      style={{ color: slide.accent }}
                      className="text-[11px] font-extrabold uppercase tracking-[0.14em] sm:text-xs"
                    >
                      {slide.kicker}
                    </p>
                    <h1 className="mt-1 font-display text-3xl font-extrabold leading-[1.02] tracking-tight text-white drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)] sm:text-5xl">
                      {slide.title}
                    </h1>
                    <p className="mt-2 text-xs font-semibold text-[#E5E7EB]/90 sm:text-sm">
                      {slide.meta}
                    </p>
                    <p className="mt-1 hidden max-w-md text-xs leading-relaxed text-[#CBD2E6]/85 sm:block">
                      {slide.tagline}
                    </p>

                    {/* Clean segmented difficulty selector directly inside Real Hunt slide */}
                    {slide.id === GameMode.RealHunt && (
                      <div className="mt-3 inline-flex items-center gap-1 rounded-xl bg-[#08090F]/72 p-1">
                        {[
                          DifficultyLevel.Casual,
                          DifficultyLevel.Standard,
                          DifficultyLevel.Intense,
                        ].map((level) => {
                          const active = selectedDifficulty === level;
                          return (
                            <button
                              key={level}
                              type="button"
                              onClick={() => {
                                soundEngine.playTap();
                                onSelectDifficulty(level);
                              }}
                              className={`min-h-[34px] rounded-lg px-3 text-[11px] font-bold transition-colors ${
                                active
                                  ? 'bg-[#F5B942] text-[#08090F]'
                                  : 'text-[#CBD2E6] hover:text-white'
                              }`}
                            >
                              {DIFFICULTY_CONFIGS[level].label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Primary Launch Actions */}
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {slide.id === GameMode.PvpBattle && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          soundEngine.playTap();
                          void requestLandscapeFullscreen();
                          onPlayZombieSolo();
                        }}
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#F5B942] px-5 font-display text-sm font-extrabold uppercase tracking-wide text-[#08090F] shadow-[0_10px_26px_rgba(245,185,66,0.42)] transition-transform active:scale-95 whitespace-nowrap sm:min-h-[50px] sm:px-6 sm:text-base"
                      >
                        <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
                        <span>Play Solo</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.unlock();
                        soundEngine.playTap();
                        void requestLandscapeFullscreen();
                        if (slide.isMultiplayer) {
                          onCreateRoom(slide.id);
                        } else {
                          onPlaySolo(slide.id);
                        }
                      }}
                      style={{
                        backgroundColor: slide.ctaBg,
                        color: slide.ctaText,
                        boxShadow: `0 10px 30px ${slide.accent}48`,
                      }}
                      className="inline-flex min-h-[48px] min-w-[134px] items-center justify-center gap-2 rounded-2xl px-5 font-display text-sm font-extrabold uppercase tracking-wide transition-transform active:scale-95 whitespace-nowrap sm:min-h-[50px] sm:min-w-[148px] sm:px-7 sm:text-base"
                    >
                      {slide.id === GameMode.PvpBattle ? (
                        <Swords className="h-4 w-4 sm:h-5 sm:w-5" />
                      ) : (
                        <Play className="h-4 w-4 fill-current sm:h-5 sm:w-5" />
                      )}
                      <span>{slide.primaryLabel}</span>
                    </button>

                    {slide.isMultiplayer && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.unlock();
                          soundEngine.playTap();
                          void requestLandscapeFullscreen();
                          onJoinRoom();
                        }}
                        className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-[#0B0D16]/75 px-4 font-display text-xs font-bold uppercase tracking-wide text-white transition-colors hover:border-white/50 active:scale-95 whitespace-nowrap sm:min-h-[50px] sm:px-5 sm:text-sm"
                      >
                        <Users className="h-4 w-4 text-[#93C5FD]" />
                        <span>Join</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* FLOATING TOP GAME BAR (Minimal, Unboxed, Pure Game App Feel) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 pb-2 pt-[max(0.6rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.5rem,env(safe-area-inset-left))] sm:pr-[max(1.5rem,env(safe-area-inset-right))]">
        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenProfile();
            }}
            className="flex min-h-[38px] items-center gap-2 rounded-xl pr-2 text-left transition-opacity hover:opacity-85"
          >
            <AvatarBadge
              avatarId={profile.avatarId}
              photoUrl={profile.photoUrl}
              size="sm"
              className="!h-8 !w-8 shrink-0"
            />
            <span className="max-w-[120px] truncate text-xs font-bold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] sm:max-w-[160px]">
              {profile.username}
            </span>
          </button>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {/* Unboxed inline stats — no website pill cards */}
          <div className="hidden items-center gap-2.5 text-xs font-bold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] md:flex">
            <span className="inline-flex items-center gap-1 tabular-nums text-[#FFD066]">
              <Coins className="h-3.5 w-3.5" />
              {profile.totalCoins.toLocaleString()}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span className="tabular-nums text-[#E5E7EB]">
              {profile.victories} Wins
            </span>
          </div>

          <PWAInstallButton variant="topbar" />

          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTap();
              onOpenShop();
            }}
            aria-label="Gun Shop"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#F5B942]/35 bg-[#08090F]/75 px-2.5 text-xs font-extrabold text-[#FFD066] transition-colors hover:bg-[#F5B942]/18"
          >
            <ShoppingBag className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">Shop</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenScoreboard();
            }}
            aria-label="Rankings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#08090F]/65 text-[#FFD066] transition-colors hover:bg-[#08090F]/90"
          >
            <Trophy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={settings.sfxEnabled ? 'Mute sound' : 'Unmute sound'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#08090F]/65 text-white transition-colors hover:bg-[#08090F]/90"
          >
            {settings.sfxEnabled ? (
              <Volume2 className="h-4 w-4 text-[#60A5FA]" />
            ) : (
              <VolumeX className="h-4 w-4 text-[#9CA3AF]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenSettings();
            }}
            aria-label="Settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#08090F]/65 text-white transition-colors hover:bg-[#08090F]/90"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* FLOATING BOTTOM GAME SWITCHER RAIL (Swipe hint + quick jump) */}
      <nav
        aria-label="Choose game mode"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex items-center justify-center pb-[max(0.65rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
      >
        <div className="no-scrollbar pointer-events-auto flex max-w-full flex-nowrap items-center gap-4 overflow-x-auto px-4 sm:gap-7">
          {GAME_SLIDES.map((slide, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                onClick={() => goToSlide(idx)}
                className="relative flex min-h-[38px] shrink-0 flex-col items-center justify-center whitespace-nowrap transition-colors"
              >
                <span
                  className={`font-display text-xs font-extrabold uppercase tracking-wider transition-colors sm:text-sm ${
                    active ? 'text-white' : 'text-white/45 hover:text-white/80'
                  }`}
                >
                  {slide.railLabel}
                </span>
                <span
                  style={{
                    backgroundColor: active ? currentSlide.accent : 'transparent',
                  }}
                  className={`mt-1 h-[3px] rounded-full transition-all duration-300 ${
                    active ? 'w-10 opacity-100' : 'w-2 opacity-0'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
