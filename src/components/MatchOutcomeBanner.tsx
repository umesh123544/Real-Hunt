import React, { useEffect } from 'react';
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
      ? 'radial-gradient(ellipse at center, rgba(245,185,66,0.42) 0%, rgba(180,83,9,0.16) 45%, rgba(245,185,66,0) 74%)'
      : outcome === 'lose'
      ? 'radial-gradient(ellipse at center, rgba(239,68,68,0.48) 0%, rgba(127,29,29,0.2) 48%, rgba(127,29,29,0) 75%)'
      : 'radial-gradient(ellipse at center, rgba(96,165,250,0.4) 0%, rgba(30,58,138,0.18) 46%, rgba(30,58,138,0) 74%)';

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
        className="pointer-events-none absolute -inset-x-8 -inset-y-4 rounded-2xl animate-outcome-aura"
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

const WIN_SPARKS = [
  { left: '16%', top: '28%', delay: '0ms', size: 'h-1.5 w-1.5' },
  { left: '24%', top: '72%', delay: '260ms', size: 'h-2 w-2' },
  { left: '34%', top: '18%', delay: '520ms', size: 'h-1.5 w-1.5' },
  { left: '66%', top: '20%', delay: '180ms', size: 'h-2 w-2' },
  { left: '77%', top: '70%', delay: '420ms', size: 'h-1.5 w-1.5' },
  { left: '84%', top: '32%', delay: '700ms', size: 'h-2 w-2' },
  { left: '46%', top: '78%', delay: '320ms', size: 'h-1.5 w-1.5' },
  { left: '56%', top: '14%', delay: '600ms', size: 'h-1.5 w-1.5' },
];

/**
 * Full-screen cinematic in-gameplay finisher shown RIGHT OVER the live camera/game
 * when a match ends: rich themed victory/defeat backdrop + rotating rays or crimson
 * tactical vignette + battle slash plate + Black Ops One slam headline + MP3 audio.
 */
export const MatchOutcomeOverlay: React.FC<MatchOutcomeOverlayProps> = ({
  outcome,
  subtitle,
  durationMs = 4200,
  playSound = true,
  onContinue,
}) => {
  const onContinueRef = React.useRef(onContinue);
  onContinueRef.current = onContinue;

  useEffect(() => {
    let soundTimer: number | null = null;
    if (playSound && outcome !== 'draw') {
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

  // Rich high-contrast full-screen backdrops tailored per outcome
  const backdropStyle =
    outcome === 'win'
      ? 'radial-gradient(circle at 50% 48%, rgba(251,191,36,0.34) 0%, rgba(120,53,15,0.46) 36%, rgba(8,14,22,0.82) 72%, rgba(4,6,11,0.94) 100%)'
      : outcome === 'lose'
      ? 'radial-gradient(circle at 50% 48%, rgba(220,38,38,0.38) 0%, rgba(127,29,29,0.56) 38%, rgba(20,5,7,0.88) 72%, rgba(5,2,3,0.96) 100%)'
      : 'radial-gradient(circle at 50% 48%, rgba(59,130,246,0.30) 0%, rgba(30,58,138,0.46) 38%, rgba(8,13,26,0.84) 72%, rgba(4,6,12,0.94) 100%)';

  const edgeVignetteStyle =
    outcome === 'win'
      ? 'inset 0 0 110px rgba(245,185,66,0.28)'
      : outcome === 'lose'
      ? 'inset 0 0 120px rgba(220,38,38,0.52)'
      : 'inset 0 0 110px rgba(59,130,246,0.28)';

  const slashBg =
    outcome === 'win'
      ? 'linear-gradient(90deg, rgba(15,10,4,0.0) 0%, rgba(46,28,6,0.72) 16%, rgba(120,53,15,0.82) 50%, rgba(46,28,6,0.72) 84%, rgba(15,10,4,0.0) 100%)'
      : outcome === 'lose'
      ? 'linear-gradient(90deg, rgba(15,3,3,0.0) 0%, rgba(69,10,10,0.78) 16%, rgba(127,29,29,0.86) 50%, rgba(69,10,10,0.78) 84%, rgba(15,3,3,0.0) 100%)'
      : 'linear-gradient(90deg, rgba(6,12,24,0.0) 0%, rgba(15,30,64,0.76) 16%, rgba(30,58,138,0.82) 50%, rgba(15,30,64,0.76) 84%, rgba(6,12,24,0.0) 100%)';

  const stripeBg =
    outcome === 'win'
      ? 'repeating-linear-gradient(-45deg, rgba(255,208,102,0.16) 0 8px, transparent 8px 18px)'
      : outcome === 'lose'
      ? 'repeating-linear-gradient(-45deg, rgba(239,68,68,0.22) 0 8px, transparent 8px 18px)'
      : 'repeating-linear-gradient(-45deg, rgba(96,165,250,0.16) 0 8px, transparent 8px 18px)';

  const ringColor =
    outcome === 'win'
      ? 'border-[#FFD066]'
      : outcome === 'lose'
      ? 'border-[#EF4444]'
      : 'border-[#60A5FA]';

  const railColor =
    outcome === 'win'
      ? 'border-[#FFD066]/70'
      : outcome === 'lose'
      ? 'border-[#EF4444]/75'
      : 'border-[#60A5FA]/70';

  const barColor =
    outcome === 'win'
      ? 'bg-[#FFD066]'
      : outcome === 'lose'
      ? 'bg-[#EF4444]'
      : 'bg-[#60A5FA]';

  const subColor =
    outcome === 'win'
      ? 'text-[#FEF08A]'
      : outcome === 'lose'
      ? 'text-[#FECACA]'
      : 'text-[#BFDBFE]';

  return (
    <button
      type="button"
      onClick={onContinue}
      aria-label={`${headline} — tap to continue`}
      style={{ background: backdropStyle, boxShadow: edgeVignetteStyle }}
      className="animate-outcome-overlay pointer-events-auto fixed inset-0 z-[65] flex cursor-pointer flex-col items-center justify-center overflow-hidden px-4 text-center backdrop-blur-[2px] select-none"
    >
      {/* Celebratory rotating sunburst rays for YOU WIN */}
      {outcome === 'win' && (
        <div
          aria-hidden="true"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(255,213,79,0.16) 0deg 10deg, transparent 10deg 24deg)',
          }}
          className="animate-outcome-rays pointer-events-none absolute left-1/2 top-1/2 h-[150vmax] w-[150vmax] -translate-x-1/2 -translate-y-1/2 opacity-70"
        />
      )}

      {/* Dramatic crimson heartbeat haze for YOU LOSE */}
      {outcome === 'lose' && (
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(ellipse at 50% 50%, rgba(239,68,68,0.28) 0%, rgba(153,27,27,0.14) 42%, transparent 72%)',
          }}
          className="animate-outcome-aura pointer-events-none absolute inset-0"
        />
      )}

      {/* Subtle fine diagonal combat texture across the dark scrim */}
      <div
        aria-hidden="true"
        style={{ backgroundImage: stripeBg, opacity: outcome === 'lose' ? 0.24 : 0.14 }}
        className="pointer-events-none absolute inset-x-0 top-0 h-14 [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div
        aria-hidden="true"
        style={{ backgroundImage: stripeBg, opacity: outcome === 'lose' ? 0.24 : 0.14 }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14 [mask-image:linear-gradient(to_top,black,transparent)]"
      />

      {/* Floating golden embers for YOU WIN */}
      {outcome === 'win' &&
        WIN_SPARKS.map((s, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            style={{ left: s.left, top: s.top, animationDelay: s.delay }}
            className={`animate-outcome-spark pointer-events-none absolute rounded-full bg-[#FFD066] shadow-[0_0_10px_#F59E0B] ${s.size}`}
          />
        ))}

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

      {/* High-contrast horizontal skewed battle plate sized generously to contain all text cleanly inside borders */}
      <div
        aria-hidden="true"
        style={{ background: slashBg }}
        className={`animate-outcome-slash pointer-events-none absolute inset-x-0 top-1/2 h-[172px] border-y-2 shadow-[0_12px_48px_rgba(0,0,0,0.65)] sm:h-[206px] ${railColor}`}
      >
        <div
          style={{ backgroundImage: stripeBg }}
          className="h-1.5 w-full opacity-55"
        />
        <div
          style={{ backgroundImage: stripeBg }}
          className="absolute inset-x-0 bottom-0 h-1.5 w-full opacity-55"
        />
      </div>

      {/* Upright centered headline + subtitle + progress + tap hint strictly inside the banner band */}
      <div className="relative flex flex-col items-center justify-center px-6 py-4">
        <div
          className={`font-outcome text-3xl leading-none uppercase tracking-[0.12em] whitespace-nowrap sm:text-5xl md:text-6xl ${textClass}`}
        >
          {headline}
        </div>

        {subtitle && (
          <p
            className={`mt-2.5 font-display text-[11px] font-bold uppercase tracking-[0.16em] drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-xs ${subColor}`}
          >
            {subtitle}
          </p>
        )}

        <div className="mt-3.5 flex w-44 flex-col items-center gap-1.5 sm:w-52">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/18 shadow-inner">
            <div
              style={{ animationDuration: `${durationMs}ms` }}
              className={`animate-outcome-progress h-full w-full rounded-full ${barColor}`}
            />
          </div>
          <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
            Tap for results →
          </span>
        </div>
      </div>
    </button>
  );
};
