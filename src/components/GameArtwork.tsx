import React, { useState } from 'react';
import { Compass } from 'lucide-react';

interface GameArtworkProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export const GameArtwork: React.FC<GameArtworkProps> = ({
  src,
  alt,
  className = '',
  fallbackTitle,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#1B1F30] via-[#121526] to-[#0B0D17] text-[#A8B0C8] ${className}`}
        role="img"
        aria-label={alt}
      >
        <Compass className="h-7 w-7 text-[#F5B942]/80" />
        {fallbackTitle && (
          <span className="mt-2 font-display text-xs font-semibold tracking-wider text-white/75">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
