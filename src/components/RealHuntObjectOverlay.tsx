import React from 'react';
import { KeyRound, Lock, PackageOpen, Search } from 'lucide-react';
import { DetectedRealObject, ScreenRect } from '../lib/objectScanner';

export interface MappedDetection {
  object: DetectedRealObject;
  rect: ScreenRect;
  role: 'scan' | 'key' | 'chest_locked' | 'chest_ready' | 'searched';
  aimed: boolean;
}

interface RealHuntObjectOverlayProps {
  detections: MappedDetection[];
  activeTargetClass: string | null;
  scanProgress: number; // 0..1 while scanning/unlocking an aimed object
  activePhase: 'key' | 'chest' | 'done';
  hidePickerMode?: boolean;
  onTapObject: (item: MappedDetection) => void;
}

/**
 * Renders crisp targeting brackets over real objects seen by the camera feed.
 * Uses pure CSS borders and transforms (no backdrop-filter over WebGL).
 */
export const RealHuntObjectOverlay: React.FC<RealHuntObjectOverlayProps> = ({
  detections,
  activeTargetClass,
  scanProgress,
  activePhase,
  hidePickerMode = false,
  onTapObject,
}) => {
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {detections.map((item) => {
        const { rect, object, role, aimed } = item;
        const isTarget =
          role === 'key' || role === 'chest_ready' || role === 'chest_locked';

        const accent =
          role === 'key'
            ? '#A78BFA'
            : role === 'chest_ready'
            ? '#FFD066'
            : role === 'chest_locked'
            ? '#F59E0B'
            : role === 'searched'
            ? '#64748B'
            : '#60A5FA';

        const badgeText = hidePickerMode
          ? role === 'chest_ready'
            ? `${object.label} · Selected Spot`
            : `${object.label} · Tap to hide`
          : role === 'key'
          ? `${object.label} · Key Signal!`
          : role === 'chest_ready'
          ? `${object.label} · Treasure Box!`
          : role === 'chest_locked'
          ? `${object.label} · Locked Box`
          : role === 'searched'
          ? `${object.label} · Empty`
          : `${object.label}`;

        const badgeIcon =
          role === 'key' ? (
            <KeyRound className="h-3 w-3 shrink-0" />
          ) : role === 'chest_ready' ? (
            <PackageOpen className="h-3 w-3 shrink-0" />
          ) : role === 'chest_locked' ? (
            <Lock className="h-3 w-3 shrink-0" />
          ) : (
            <Search className="h-3 w-3 shrink-0" />
          );

        const clampedLeft = Math.max(8, Math.min(window.innerWidth - 48, rect.left));
        const clampedTop = Math.max(8, Math.min(window.innerHeight - 48, rect.top));
        const clampedWidth = Math.max(48, Math.min(window.innerWidth - clampedLeft - 8, rect.width));
        const clampedHeight = Math.max(48, Math.min(window.innerHeight - clampedTop - 8, rect.height));

        const showProgressRing = aimed && isTarget && scanProgress > 0.02;
        const isHintedMatch =
          activeTargetClass &&
          object.className === activeTargetClass &&
          activePhase !== 'done';

        return (
          <button
            key={object.id}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onTapObject(item);
            }}
            style={{
              left: clampedLeft,
              top: clampedTop,
              width: clampedWidth,
              height: clampedHeight,
              borderColor: aimed ? accent : isTarget ? `${accent}CC` : `${accent}55`,
              boxShadow:
                isTarget || aimed
                  ? `0 0 ${aimed ? 26 : 14}px ${accent}${aimed ? '66' : '33'}`
                  : 'none',
            }}
            aria-label={badgeText}
            className={`pointer-events-auto absolute rounded-2xl border-2 transition-[box-shadow,border-color] duration-150 ${
              isTarget ? 'bg-black/10' : 'bg-transparent'
            } ${isHintedMatch ? 'animate-pulse' : ''}`}
          >
            {/* Corner bracket accents */}
            <span
              style={{ borderColor: accent }}
              className="pointer-events-none absolute -top-0.5 -left-0.5 h-4 w-4 rounded-tl-xl border-t-[3px] border-l-[3px]"
            />
            <span
              style={{ borderColor: accent }}
              className="pointer-events-none absolute -top-0.5 -right-0.5 h-4 w-4 rounded-tr-xl border-t-[3px] border-r-[3px]"
            />
            <span
              style={{ borderColor: accent }}
              className="pointer-events-none absolute -bottom-0.5 -left-0.5 h-4 w-4 rounded-bl-xl border-b-[3px] border-l-[3px]"
            />
            <span
              style={{ borderColor: accent }}
              className="pointer-events-none absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-br-xl border-b-[3px] border-r-[3px]"
            />

            {/* Floating object label tag */}
            <span
              style={{
                borderColor: `${accent}AA`,
                color: isTarget ? '#FFFFFF' : '#CBD2E6',
                backgroundColor: isTarget ? 'rgba(11,13,22,0.92)' : 'rgba(11,13,22,0.75)',
              }}
              className="pointer-events-none absolute -top-7 left-1 inline-flex max-w-[200px] items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap truncate"
            >
              <span style={{ color: accent }}>{badgeIcon}</span>
              <span className="truncate">{badgeText}</span>
            </span>

            {/* Center X-Ray shimmer & progress ring when target object is aimed */}
            {isTarget && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                {showProgressRing ? (
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="rgba(11,13,22,0.55)"
                      stroke="rgba(255,255,255,0.2)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke={accent}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={`${Math.PI * 52}`}
                      strokeDashoffset={`${Math.PI * 52 * (1 - scanProgress)}`}
                    />
                  </svg>
                ) : (
                  <span
                    style={{
                      borderColor: `${accent}AA`,
                      backgroundColor: 'rgba(11,13,22,0.52)',
                      color: accent,
                    }}
                    className="flex h-11 w-11 items-center justify-center rounded-full border-2"
                  >
                    {role === 'key' ? (
                      <KeyRound className="h-5 w-5" />
                    ) : role === 'chest_ready' ? (
                      <PackageOpen className="h-5 w-5" />
                    ) : (
                      <Lock className="h-5 w-5" />
                    )}
                  </span>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
