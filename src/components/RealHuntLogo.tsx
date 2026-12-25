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

  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <div
        className={`relative shrink-0 overflow-hidden border border-[#F5B942]/45 bg-[#08090F] ${iconClass}`}
      >
        <img
          src="/crosshunt-icon.jpg"
          alt="Game emblem"
          className="h-full w-full object-cover"
        />
      </div>
      {showTagline && (
        <span className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#CBD2E6]">
          Lock · Shoot · Loot
        </span>
      )}
    </div>
  );
};
