import React, { useEffect } from 'react';
import { Crown, Trophy } from 'lucide-react';
import { soundEngine } from '../lib/audio';

export type MatchOutcome = 'win' | 'lose' | 'draw';

interface MatchOutcomeBannerProps {
  outcome: MatchOutcome;
  subtitle?: string;
  size?: 'md' | 'lg';
  align?: 'left' | 'center';
}

/**
 * High-impact tactical shooter headline ("YOU WIN" / "YOU LOSE" / "DRAW")
 * rendered in Black Ops One with metallic gradient extrusion, side chevron
 * slash lines, and compositor-only slam entrance animations.
 */
export const MatchOutcomeBanner: React.FC<MatchOutcomeBannerProps> = ({
  outcome,
  subtitle,
  size = 'lg',
  align = 'left',
}) => {
  const headline =
    outcome === 'win' ? 'YOU WIN' : outcome === 'lose' ? 'YOU LOSE' : 'DRAW';

  const textClass =
    outcome === 'win'
      ? 'outcome-win-text animate-outcome-win'
      : outcome === 'lose'
      ? 'outcome-lose-text animate-outcome-lose'
      : 'outcome-draw-text animate-outcome-win';

  const auraBg =
    outcome === 'win'
      ? 'radial-gradient(ellipse at center, rgba(245,185,66,0.38) 0%, rgba(245,185,66,0) 70%)'
      : outcome === 'lose'
      ? 'radial-gradient(ellipse at center, rgba(239,68,68,0.42) 0%, rgba(127,29,29,0) 70%)'
      : 'radial-gradient(ellipse at center, rgba(96,165,250,0.35) 0%, rgba(30,58,138,0) 70%)';

  const barGradient =
    outcome === 'win'
      ? 'from-transparent via-[#FFD066] to-[#F59E0B]'
      : outcome === 'lose'
      ? 'from-transparent via-[#EF4444] to-[#991B1B]'
      : 'from-transparent via-[#60A5FA] to-[#2563EB]';

  const subtitleColor =
    outcome === 'win'
      ? 'text-[#FFE082]'
      : outcome === 'lose'
      ? 'text-[#FCA5A5]'
      : 'text-[#93C5FD]';

  const sizeClass =
    size === 'lg'
      ? 'text-4xl sm:text-5xl leading-[0.95]'
      : 'text-3xl sm:text-4xl leading-[0.95]';

  const alignment = align === 'center' ? 'items-center text-center' : 'items-start text-left';

  return (
    <div className={`relative inline-flex flex-col ${alignment} select-none`}>
      <div
        className="pointer-events-none absolute -inset-x-6 -inset-y-3 rounded-full animate-outcome-aura"
        style={{ background: auraBg }}
        aria-hidden="true"
      />
      <div
        className={`relative font-outcome tracking-[0.06em] uppercase whitespace-nowrap ${sizeClass} ${textClass}`}
      >
        {headline}
      </div>
      <div
        className={`relative mt-1 h-[3px] w-full max-w-[230px] rounded-full bg-gradient-to-r ${barGradient} origin-left animate-outcome-bar`}
        aria-hidden="true"
      />
      {subtitle && (
        <p
          className={`relative mt-1.5 font-display text-[11px] font-bold tracking-[0.14em] uppercase ${subtitleColor}`}
        >
          {subtitle}
        </p>
      )}
    </div>
  );
};

interface MatchOutcomeOverlayProps {
  outcome: MatchOutcome;
  subtitle?: string;
  durationMs?: number;
  playSound?: boolean;
  onContinue: () => void;
}

/**
 * Full-screen cinematic in-gameplay finisher shown RIGHT OVER the live camera/game
 * when a match ends: dramatic slash banner + shockwave ring + Black Ops One slam
 * headline + synchronized real MP3 audio, then auto-advances to the results card.
 */
export const MatchOutcomeOverlay: React.FC<MatchOutcomeOverlayProps> = ({
  outcome,
  subtitle,
  durationMs = 2400,
  playSound = true,
  onContinue,
}) => {
  const onContinueRef = React.useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    let soundTimer: number | null = null;
    if (playSound && outcome !== 'draw') {
      // Slight 70ms offset so the uploaded voice lands precisely with the text slam impact
      soundTimer = window.setTimeout(() => {
        if (outcome === 'win') soundEngine.playVictory();
        else soundEngine.playDefeat();
      }, 70);
    }
    const advanceTimer = window.setTimeout(() => {
      onContinueRef.current();
    }, durationMs);
    return () => {
      if (soundTimer !== null) window.clearTimeout(soundTimer);
      window.clearTimeout(advanceTimer);
    };
  }, [durationMs, outcome, playSound]);

  const headline =
    outcome === 'win' ? 'YOU WIN' : outcome === 'lose' ? 'YOU LOSE' : 'DRAW';

  const textClass =
    outcome === 'win'
      ? 'outcome-win-text animate-outcome-win'
      : outcome === 'lose'
      ? 'outcome-lose-text animate-outcome-lose'
      : 'outcome-draw-text animate-outcome-win';

  const backdropStyle =
    outcome === 'win'
      ? 'radial-gradient(circle at center, rgba(245,185,66,0.28) 0%, rgba(12,10,6,0.78) 62%, rgba(4,5,9,0.92) 100%)'
      : outcome === 'lose'
      ? 'radial-gradient(circle at center, rgba(220,38,38,0.34) 0%, rgba(20,4,4,0.82) 60%, rgba(4,4,7,0.94) 100%)'
      : 'radial-gradient(circle at center, rgba(59,130,246,0.28) 0%, rgba(8,12,24,0.82) 62%, rgba(4,5,9,0.92) 100%)';

  const slashBg =
    outcome === 'win'
      ? 'linear-gradient(90deg, rgba(245,185,66,0) 0%, rgba(245,185,66,0.24) 22%, rgba(245,185,66,0.36) 50%, rgba(245,185,66,0.24) 78%, rgba(245,185,66,0) 100%)'
      : outcome === 'lose'
      ? 'linear-gradient(90deg, rgba(239,68,68,0) 0%, rgba(185,28,28,0.28) 22%, rgba(239,68,68,0.4) 50%, rgba(185,28,28,0.28) 78%, rgba(239,68,68,0) 100%)'
      : 'linear-gradient(90deg, rgba(96,165,250,0) 0%, rgba(59,130,246,0.24) 22%, rgba(96,165,250,0.35) 50%, rgba(59,130,246,0.24) 78%, rgba(96,165,250,0) 100%)';

  const ringColor =
    outcome === 'win'
      ? 'border-[#FFD066]'
      : outcome === 'lose'
      ? 'border-[#EF4444]'
      : 'border-[#60A5FA]';

  const barColor =
    outcome === 'win'
      ? 'bg-[#FFD066]'
      : outcome === 'lose'
      ? 'bg-[#EF4444]'
      : 'bg-[#60A5FA]';

  const subColor =
    outcome === 'win'
      ? 'text-[#FFE082]'
      : outcome === 'lose'
      ? 'text-[#FCA5A5]'
      : 'text-[#BFDBFE]';

  return (
    <button
      type="button"
      onClick={onContinue}
      aria-label={`${headline} — tap to continue`}
      style={{ background: backdropStyle }}
      className="animate-outcome-overlay pointer-events-auto fixed inset-0 z-[65] flex h-dvh w-screen cursor-pointer flex-col items-center justify-center overflow-hidden px-4 text-center backdrop-blur-[2px] select-none"
    >
      {/* Expanding shockwave rings */}
      <span
        aria-hidden="true"
        className={`animate-outcome-ring pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 rounded-full border-4 ${ringColor}`}
      />
      <span
        aria-hidden="true"
        style={{ animationDelay: '140ms' }}
        className={`animate-outcome-ring pointer-events-none absolute left-1/2 top-1/2 h-40 w-40 rounded-full border-2 ${ringColor}`}
      />

      {/* Dynamic diagonal battle slash bar behind the text */}
      <div
        aria-hidden="true"
        style={{ background: slashBg }}
        className={`animate-outcome-slash pointer-events-none absolute inset-x-0 top-1/2 h-28 border-y ${
          outcome === 'win'
            ? 'border-[#FFD066]/45'
            : outcome === 'lose'
            ? 'border-[#EF4444]/45'
            : 'border-[#60A5FA]/45'
        } sm:h-36`}
      />

      {/* Emblem icon */}
      <div
        className={`relative mb-2 flex h-12 w-12 items-center justify-center rounded-2xl border shadow-lg sm:h-14 sm:w-14 ${
          outcome === 'win'
            ? 'border-[#FFD066]/60 bg-[#F5B942]/22 text-[#FFD066]'
            : outcome === 'lose'
            ? 'border-[#EF4444]/60 bg-[#7F1D1D]/55 text-[#FECACA]'
            : 'border-[#60A5FA]/60 bg-[#1E3A8A]/45 text-[#BFDBFE]'
        }`}
      >
        {outcome === 'draw' ? (
          <Crown className="h-6 w-6 sm:h-7 sm:w-7" />
        ) : (
          <Trophy className="h-6 w-6 sm:h-7 sm:w-7" />
        )}
      </div>

      {/* Giant Black Ops One slam headline */}
      <div
        className={`relative font-outcome text-5xl uppercase tracking-[0.06em] whitespace-nowrap sm:text-7xl md:text-8xl leading-none ${textClass}`}
      >
        {headline}
      </div>

      {subtitle && (
        <p
          className={`relative mt-2 font-display text-xs font-extrabold uppercase tracking-[0.18em] sm:text-sm ${subColor}`}
        >
          {subtitle}
        </p>
      )}

      {/* Sleek progress bar to next screen + subtle tap hint */}
      <div className="relative mt-5 flex w-44 flex-col items-center gap-1.5 sm:w-56">
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            style={{ animationDuration: `${durationMs}ms` }}
            className={`animate-outcome-progress h-full w-full rounded-full ${barColor}`}
          />
        </div>
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-white/70">
          Tap for results →
        </span>
      </div>
    </button>
  );
};
