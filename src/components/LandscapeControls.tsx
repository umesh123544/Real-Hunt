import React, { useCallback, useRef, useState } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import { TREASURE_META, TreasureKind } from '../types/game';
import { RadarBlip } from '../three/TreasureOverlayScene';
import { soundEngine } from '../lib/audio';

export interface MovementVector {
  x: number; // -1 (left) to 1 (right)
  y: number; // -1 (backward) to 1 (forward)
}

export interface CenterTargetInfo {
  id: string;
  kind: TreasureKind;
  distance: number;
}

interface MovementJoystickProps {
  movementRef: React.MutableRefObject<MovementVector>;
  disabled?: boolean;
}

/**
 * Multi-touch-safe left-thumb virtual joystick for landscape movement.
 * Writes directly into movementRef to avoid React re-renders during drag.
 */
export const MovementJoystick: React.FC<MovementJoystickProps> = ({
  movementRef,
  disabled = false,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  const [active, setActive] = useState(false);

  const DEADZONE = 0.1;

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    movementRef.current = { x: 0, y: 0 };
    setKnobOffset({ x: 0, y: 0 });
    setActive(false);
  }, [movementRef]);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const maxRadius = Math.max(24, rect.width * 0.32);
      const dist = Math.hypot(dx, dy);

      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }

      setKnobOffset({ x: dx, y: dy });

      const nx = dx / maxRadius;
      const ny = -dy / maxRadius; // screen up => forward (+y)
      const mag = Math.hypot(nx, ny);
      if (mag < DEADZONE) {
        movementRef.current = { x: 0, y: 0 };
      } else {
        movementRef.current = { x: nx, y: ny };
      }
    },
    [movementRef]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || pointerIdRef.current !== null) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    resetStick();
  };

  return (
    <div
      ref={padRef}
      role="application"
      aria-label="Movement joystick"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      style={{ touchAction: 'none' }}
      className={`pointer-events-auto relative flex h-[88px] w-[88px] sm:h-24 sm:w-24 md:h-28 md:w-28 shrink-0 items-center justify-center rounded-full border bg-[#0B0D16]/70 select-none transition-colors ${
        active
          ? 'border-[#F5B942]/70'
          : 'border-white/20 hover:border-white/35'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      {/* Subtle cross ticks */}
      <div className="pointer-events-none absolute inset-3 rounded-full border border-white/10" />
      <div className="pointer-events-none absolute top-1.5 h-1.5 w-1.5 rounded-full bg-white/35" />
      <div className="pointer-events-none absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-white/20" />
      <div className="pointer-events-none absolute left-1.5 h-1.5 w-1.5 rounded-full bg-white/20" />
      <div className="pointer-events-none absolute right-1.5 h-1.5 w-1.5 rounded-full bg-white/20" />

      {/* Movable thumb knob */}
      <div
        className={`pointer-events-none h-10 w-10 sm:h-11 sm:w-11 rounded-full border-2 shadow-lg transition-colors ${
          active
            ? 'border-[#FFD066] bg-[#F5B942]/90'
            : 'border-white/50 bg-[#1B2034]/95'
        }`}
        style={{
          transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
        }}
      />
    </div>
  );
};

interface LiveRadarProps {
  blips: RadarBlip[];
}

/**
 * Compact circular radar showing nearby treasures relative to the player's
 * current heading and walked position.
 */
export const LiveRadar: React.FC<LiveRadarProps> = ({ blips }) => {
  const RADIUS = 28;

  return (
    <div
      aria-label="Treasure radar"
      className="pointer-events-none relative flex h-[72px] w-[72px] sm:h-[82px] sm:w-[82px] shrink-0 items-center justify-center rounded-full border border-white/18 bg-[#0B0D16]/85 overflow-hidden"
    >
      {/* Range rings */}
      <div className="absolute inset-2.5 rounded-full border border-white/10" />
      <div className="absolute inset-6 rounded-full border border-white/10" />

      {/* Forward FOV wedge */}
      <div
        className="absolute inset-0 opacity-25"
        style={{
          background:
            'conic-gradient(from -28deg at 50% 50%, rgba(96,165,250,0.65) 0deg, rgba(96,165,250,0.65) 56deg, transparent 56deg)',
        }}
      />

      {/* Cross lines */}
      <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/10" />
      <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-white/10" />

      {/* Treasure dots */}
      {blips.map((b) => {
        const rad = (b.relAngleDeg * Math.PI) / 180;
        const distMeters = b.distance ?? 4.5;
        const norm = Math.min(1, Math.max(0.18, distMeters / 8.5));
        const px = Math.sin(rad) * norm * RADIUS;
        const py = -Math.cos(rad) * norm * RADIUS;
        const dotColor =
          b.kind === TreasureKind.Diamond
            ? '#60A5FA'
            : b.kind === TreasureKind.Key
            ? '#A78BFA'
            : b.kind === TreasureKind.Chest
            ? '#FFD066'
            : '#F5B942';

        return (
          <div
            key={b.id}
            style={{
              transform: `translate(${px}px, ${py}px)`,
              backgroundColor: dotColor,
            }}
            className={`absolute rounded-full ${
              b.kind === TreasureKind.Chest ? 'h-2.5 w-2.5 ring-1 ring-white/70' : 'h-1.5 w-1.5'
            }`}
          />
        );
      })}

      {/* Center player dot */}
      <div className="relative z-10 h-2 w-2 rounded-full bg-white ring-2 ring-[#60A5FA]/60" />
    </div>
  );
};

interface CenterCollectButtonProps {
  target: CenterTargetInfo | null;
  onPress: () => void;
  disabled?: boolean;
}

/**
 * Right-thumb primary action button that locks onto and collects whatever
 * treasure is centered inside the crosshair.
 */
export const CenterCollectButton: React.FC<CenterCollectButtonProps> = ({
  target,
  onPress,
  disabled = false,
}) => {
  const locked = Boolean(target) && !disabled;
  const meta = target ? TREASURE_META[target.kind] : null;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        soundEngine.playTap();
        onPress();
      }}
      aria-label={
        locked && meta
          ? `Collect ${meta.label}`
          : 'Aim crosshair at treasure to collect'
      }
      className={`pointer-events-auto relative flex h-16 w-16 sm:h-[72px] sm:w-[72px] shrink-0 flex-col items-center justify-center rounded-full border-2 font-display transition-all active:scale-95 ${
        locked
          ? 'border-[#FFD066] bg-[#F5B942] text-[#08090F] shadow-[0_0_24px_rgba(245,185,66,0.5)]'
          : 'border-white/25 bg-[#0B0D16]/85 text-[#CBD2E6]'
      } ${disabled ? 'opacity-40' : ''}`}
    >
      <Crosshair className="h-6 w-6" />
      <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wide">
        {locked ? 'Grab' : 'Scan'}
      </span>
    </button>
  );
};

interface RecenterButtonProps {
  onPress: () => void;
}

export const RecenterButton: React.FC<RecenterButtonProps> = ({ onPress }) => (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      soundEngine.playTap();
      onPress();
    }}
    aria-label="Recenter camera view and position"
    title="Recenter view (R)"
    className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B0D16]/88 text-[#CBD2E6] hover:text-white active:scale-95"
  >
    <RotateCcw className="h-4 w-4" />
  </button>
);
