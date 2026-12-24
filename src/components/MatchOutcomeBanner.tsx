import React from 'react';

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
