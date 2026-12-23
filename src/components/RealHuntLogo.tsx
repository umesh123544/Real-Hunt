import React from 'react';

interface RealHuntLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
  className?: string;
}

export const RealHuntLogo: React.FC<RealHuntLogoProps> = ({
  size = 'md',
  showTagline = false,
  className = '',
}) => {
  const iconClass =
    size === 'lg'
      ? 'h-16 w-16 rounded-2xl shadow-[0_0_28px_rgba(239,68,68,0.45)]'
      : size === 'sm'
      ? 'h-8 w-8 rounded-lg shadow-[0_0_12px_rgba(239,68,68,0.32)]'
      : 'h-11 w-11 rounded-xl shadow-[0_0_18px_rgba(239,68,68,0.38)]';

  const textClass =
    size === 'lg'
      ? 'text-4xl sm:text-5xl tracking-[0.1em]'
      : size === 'sm'
      ? 'text-base sm:text-lg tracking-[0.09em]'
      : 'text-2xl tracking-[0.1em]';

  return (
    <div className={`inline-flex items-center gap-2.5 sm:gap-3 ${className}`}>
      <div
        className={`relative shrink-0 overflow-hidden border border-[#F5B942]/45 bg-[#08090F] ${iconClass}`}
      >
        <img
          src="/crosshunt-icon.jpg"
          alt="CROSSHUNT emblem"
          className="h-full w-full object-cover"
        />
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold whitespace-nowrap text-white ${textClass}`}
        >
          CROSS
          <span className="bg-gradient-to-r from-[#EF4444] via-[#F97316] to-[#F5B942] bg-clip-text text-transparent">
            HUNT
          </span>
        </span>
        {showTagline && (
          <span className="mt-1.5 text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#CBD2E6]">
            Lock · Shoot · Loot
          </span>
        )}
      </div>
    </div>
  );
};
