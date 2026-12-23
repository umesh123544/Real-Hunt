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
  const iconDim = size === 'lg' ? 56 : size === 'sm' ? 30 : 40;
  const textClass =
    size === 'lg'
      ? 'text-4xl sm:text-5xl tracking-[0.12em]'
      : size === 'sm'
      ? 'text-lg tracking-[0.1em]'
      : 'text-2xl tracking-[0.12em]';

  return (
    <div className={`inline-flex items-center gap-3 ${className}`}>
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="rh-ring" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="52%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#F5B942" />
          </linearGradient>
          <linearGradient id="rh-gem" x1="32" y1="14" x2="32" y2="50" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE18F" />
            <stop offset="55%" stopColor="#F5B942" />
            <stop offset="100%" stopColor="#C98718" />
          </linearGradient>
        </defs>
        <polygon
          points="32,4 56,18 56,46 32,60 8,46 8,18"
          fill="#0E1018"
          stroke="url(#rh-ring)"
          strokeWidth="2.8"
        />
        <polygon
          points="32,14 45,28 32,50 19,28"
          fill="url(#rh-gem)"
          fillOpacity="0.95"
        />
        <polygon points="32,14 45,28 32,30" fill="#FFF3C4" fillOpacity="0.65" />
        <polygon points="19,28 32,30 32,50" fill="#A96E0C" fillOpacity="0.45" />
        <line x1="12" y1="32" x2="18" y2="32" stroke="#60A5FA" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="46" y1="32" x2="52" y2="32" stroke="#60A5FA" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="8" x2="32" y2="12" stroke="#FFD066" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="52" x2="32" y2="56" stroke="#8B5CF6" strokeWidth="2.2" strokeLinecap="round" />
      </svg>

      <div className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold whitespace-nowrap text-white ${textClass}`}
        >
          REAL <span className="text-[#F5B942]">HUNT</span>
        </span>
        {showTagline && (
          <span className="mt-1.5 text-xs sm:text-sm font-medium tracking-[0.04em] text-[#A8B0C8]">
            The Real World Is Your Playground.
          </span>
        )}
      </div>
    </div>
  );
};
