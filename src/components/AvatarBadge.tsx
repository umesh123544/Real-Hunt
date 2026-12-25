import React, { useEffect, useState } from 'react';
import { AvatarId, GAME_IMAGES } from '../types/game';
import { GameArtwork } from './GameArtwork';

interface AvatarBadgeProps {
  avatarId: AvatarId;
  photoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const AVATAR_STYLES: Record<
  AvatarId,
  { ring: string; label: string; filterClass: string }
> = {
  [AvatarId.Explorer]: {
    ring: 'ring-[#F5B942]/70',
    label: 'Explorer',
    filterClass: '',
  },
  [AvatarId.Phantom]: {
    ring: 'ring-[#A78BFA]/75',
    label: 'Phantom',
    filterClass: 'hue-rotate-[38deg] saturate-125',
  },
  [AvatarId.Vanguard]: {
    ring: 'ring-[#60A5FA]/75',
    label: 'Vanguard',
    filterClass: 'hue-rotate-[-20deg] contrast-110',
  },
  [AvatarId.Seeker]: {
    ring: 'ring-[#FFD066]/80',
    label: 'Seeker',
    filterClass: 'brightness-110 saturate-110',
  },
};

export const AVATAR_OPTIONS = Object.values(AvatarId).map((id) => ({
  id,
  label: AVATAR_STYLES[id].label,
}));

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatarId,
  photoUrl,
  size = 'md',
  className = '',
}) => {
  const style = AVATAR_STYLES[avatarId] ?? AVATAR_STYLES[AvatarId.Explorer];
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoUrl]);

  const dim =
    size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-20 w-20' : 'h-12 w-12';

  const showPhoto = Boolean(photoUrl && !imgFailed);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-[#141724] ring-2 ${style.ring} ${dim} ${className}`}
    >
      {showPhoto ? (
        <img
          src={photoUrl!}
          alt="Player profile"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-center"
        />
      ) : (
        <GameArtwork
          src={GAME_IMAGES.avatarDefault}
          alt={`${style.label} avatar`}
          className={`h-full w-full object-cover ${style.filterClass}`}
        />
      )}
    </div>
  );
};
