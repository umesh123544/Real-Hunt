import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  Flashlight,
  FlashlightOff,
  Maximize2,
  QrCode,
  RefreshCw,
  X,
} from 'lucide-react';
import { soundEngine } from '../lib/audio';

const CODE_REGEX = /^[A-Z0-9]{6}$/;

/**
 * Extracts a 6-character alphanumeric room code from a QR payload:
 * - Full invite URL: https://.../?room=H9K2QP
 * - Prefixed text:   REALHUNT:H9K2QP / CROSSHUNT:H9K2QP / ROOM:H9K2QP
 * - Plain code:      H9K2QP
 */
export function parseRoomCodeFromQr(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Check URL query parameter first
  try {
    const parsed = new URL(trimmed);
    const param = parsed.searchParams.get('room');
    if (param) {
      const upper = param.trim().toUpperCase();
      if (CODE_REGEX.test(upper)) return upper;
    }
  } catch {
    // Not a full URL; fall through to pattern checks
  }

  // Check key=value inside non-standard query strings
  const queryMatch = trimmed.match(/[?&#]room=([A-Za-z0-9]{6})(?:[&#\s]|$)/i);
  if (queryMatch) {
    return queryMatch[1].toUpperCase();
  }

  // Check prefixed payloads like REALHUNT:ABC123 or ROOM-ABC123
  const prefixMatch = trimmed.match(/(?:REALHUNT|CROSSHUNT|ROOM)[:\s-]+([A-Za-z0-9]{6})$/i);
  if (prefixMatch) {
    return prefixMatch[1].toUpperCase();
  }

  // Plain 6-character room code
  const upper = trimmed.toUpperCase();
  if (CODE_REGEX.test(upper)) {
    return upper;
  }

  return null;
}

export function buildRoomInviteUrl(code: string): string {
  const clean = code.trim().toUpperCase();
  if (typeof window === 'undefined') return clean;
  try {
    const url = new URL(window.location.origin);
    url.searchParams.set('room', clean);
    return url.toString();
  } catch {
    return clean;
  }
}

interface RoomQrCardProps {
  code: string;
  sizeClass?: string;
}

/**
 * Crisp high-contrast QR code tile encoded with the room invite link (?room=CODE).
 * Works with both the in-app camera scanner and the phone's built-in camera app.
 * Tapping zooms the QR full-screen for fast scanning in bright rooms or from a distance.
 */
export const RoomQrCard: React.FC<RoomQrCardProps> = ({
  code,
  sizeClass = 'h-[88px] w-[88px] sm:h-[104px] sm:w-[104px]',
}) => {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const payload = buildRoomInviteUrl(code);
    void QRCode.toDataURL(payload, {
      width: 420,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B0D16',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [code]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundEngine.playTap();
          setZoomOpen(true);
        }}
        aria-label={`Show large QR code for room ${code}`}
        className="group relative flex shrink-0 flex-col items-center gap-1 rounded-2xl border border-white/15 bg-white p-1.5 shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-transform active:scale-95"
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code for room ${code}`}
            className={`${sizeClass} block rounded-lg object-contain`}
            draggable={false}
          />
        ) : (
          <div className={`${sizeClass} flex items-center justify-center rounded-lg bg-[#F1F5F9] text-[#0B0D16]`}>
            <QrCode className="h-8 w-8 animate-pulse opacity-60" />
          </div>
        )}
        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#0B0D16]/75">
          <Maximize2 className="h-2.5 w-2.5" />
          Scan QR
        </span>
      </button>

      {zoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Room ${code} QR code`}
          onClick={() => {
            soundEngine.playTap();
            setZoomOpen(false);
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#06080E]/92 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-full w-full max-w-md flex-col items-center gap-3 rounded-3xl border border-[#F5B942]/45 bg-[#111420] p-4 shadow-2xl sm:flex-row sm:gap-6 sm:p-6"
          >
            <div className="shrink-0 rounded-2xl bg-white p-2.5 shadow-lg">
              {dataUrl ? (
                <img
                  src={dataUrl}
                  alt={`Large QR code for room ${code}`}
                  className="block h-[min(56vh,230px)] w-[min(56vh,230px)] object-contain"
                  draggable={false}
                />
              ) : (
                <div className="flex h-[200px] w-[200px] items-center justify-center text-[#0B0D16]">
                  <QrCode className="h-12 w-12 animate-pulse" />
                </div>
              )}
            </div>

            <div className="flex min-w-0 flex-1 flex-col items-center text-center sm:items-start sm:text-left">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA6C2]">
                Scan to Join Room
              </span>
              <div className="mt-1 font-mono text-3xl font-extrabold tracking-[0.22em] text-[#FFD066]">
                {code}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#CBD2E6]">
                Ask your friend to scan this QR with the in-app camera scanner or type the code above.
              </p>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setZoomOpen(false);
                }}
                className="mt-4 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#F5B942] px-4 text-sm font-bold text-[#08090F] hover:bg-[#FFD066]"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement) => Promise<BarcodeDetectorResult[]>;
}

type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorInstance;

interface QrScannerModalProps {
  onDetected: (code: string) => void;
  onClose: () => void;
}

/**
 * Full-screen live camera QR code scanner.
 * Uses native BarcodeDetector when available and falls back to jsQR on canvas
 * so scanning works reliably across Android Chrome, ColorOS, Firefox, and iOS Safari.
 */
export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  onDetected,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectedRef = useRef(false);
  const detectorRef = useRef<BarcodeDetectorInstance | null>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;

  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [invalidHint, setInvalidHint] = useState<string | null>(null);
  const [scanLinePct, setScanLinePct] = useState(12);
  const [restartTick, setRestartTick] = useState(0);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraReady(false);
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  // Animate the subtle scan laser bar smoothly
  useEffect(() => {
    let dir = 1;
    let pos = 14;
    const id = window.setInterval(() => {
      pos += dir * 6;
      if (pos >= 86) {
        pos = 86;
        dir = -1;
      } else if (pos <= 14) {
        pos = 14;
        dir = 1;
      }
      setScanLinePct(pos);
    }, 90);
    return () => window.clearInterval(id);
  }, []);

  // Start camera stream
  useEffect(() => {
    let cancelled = false;
    detectedRef.current = false;
    setCameraError(null);
    setCameraReady(false);
    setInvalidHint(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera is not supported on this browser. Type the 6-character code instead.');
      return;
    }

    const start = async () => {
      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
          };
          setTorchSupported(Boolean(caps.torch));
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        if (!cancelled) {
          setCameraReady(true);
        }
      } catch (err) {
        if (cancelled) return;
        const name = (err as { name?: string })?.name ?? '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setCameraError(
            'Camera permission denied. Allow camera access in browser settings or type the room code.'
          );
        } else {
          setCameraError(
            'Could not open camera. Make sure no other app is using it, or type the room code.'
          );
        }
      }
    };

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [facing, restartTick, stopCamera]);

  // Continuous QR scanning loop (BarcodeDetector fast-path + jsQR universal fallback)
  useEffect(() => {
    if (!cameraReady) return;

    const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (BD && !detectorRef.current) {
      try {
        detectorRef.current = new BD({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = null;
      }
    }

    let busy = false;
    const handlePayload = (raw: string) => {
      if (detectedRef.current) return;
      const roomCode = parseRoomCodeFromQr(raw);
      if (roomCode) {
        detectedRef.current = true;
        soundEngine.playTap();
        if (navigator.vibrate) {
          navigator.vibrate([45, 30, 65]);
        }
        stopCamera();
        onDetectedRef.current(roomCode);
      } else {
        setInvalidHint('Not a valid room QR code. Scan the QR shown in the host lobby.');
      }
    };

    const id = window.setInterval(async () => {
      if (busy || detectedRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }
      busy = true;
      try {
        // 1. Hardware-accelerated native scanner when available
        if (detectorRef.current) {
          const hits = await detectorRef.current.detect(video).catch(() => []);
          for (const item of hits) {
            if (item.rawValue) {
              handlePayload(item.rawValue);
              if (detectedRef.current) return;
            }
          }
        }

        // 2. Universal pure-JS fallback (works on all Android/iOS/desktop browsers)
        let canvas = canvasRef.current;
        if (!canvas) {
          canvas = document.createElement('canvas');
          canvasRef.current = canvas;
        }
        const scale = Math.min(1, 520 / video.videoWidth);
        const w = Math.max(160, Math.round(video.videoWidth * scale));
        const h = Math.max(120, Math.round(video.videoHeight * scale));
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const decoded = jsQR(imageData.data, w, h, {
            inversionAttempts: 'attemptBoth',
          });
          if (decoded && decoded.data) {
            handlePayload(decoded.data);
          }
        }
      } finally {
        busy = false;
      }
    }, 130);

    return () => window.clearInterval(id);
  }, [cameraReady, stopCamera]);

  const handleToggleTorch = async () => {
    soundEngine.playTap();
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Room QR Code"
      className="fixed inset-0 z-[75] flex flex-col overflow-hidden bg-[#05070C]"
    >
      {/* Live Camera Preview */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`h-full w-full object-cover ${facing === 'user' ? '-scale-x-100' : ''}`}
      />

      {/* Dark Vignette Overlay around Center Scan Frame */}
      <div className="pointer-events-none fixed inset-0 bg-[#05070C]/45" />

      {/* Top Controls Bar */}
      <div className="pointer-events-auto fixed inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-[#05070C]/90 via-[#05070C]/55 to-transparent px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#F5B942]/45 bg-[#F5B942]/15 text-[#FFD066]">
            <Camera className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold text-white sm:text-base">
              Scan Room QR Code
            </h2>
            <p className="truncate text-[11px] text-[#CBD2E6]">
              Point camera at host&apos;s QR code
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {torchSupported && (
            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              aria-label={torchOn ? 'Turn flashlight off' : 'Turn flashlight on'}
              className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                torchOn
                  ? 'border-[#F5B942] bg-[#F5B942]/25 text-[#FFD066]'
                  : 'border-white/15 bg-[#0F1320]/85 text-white'
              }`}
            >
              {torchOn ? <Flashlight className="h-4 w-4" /> : <FlashlightOff className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setFacing((prev) => (prev === 'environment' ? 'user' : 'environment'));
            }}
            aria-label="Switch camera"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0F1320]/85 text-white"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              stopCamera();
              onClose();
            }}
            aria-label="Close scanner"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-[#0F1320]/85 text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center QR Target Frame */}
      {!cameraError && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative h-[min(62vh,240px)] w-[min(62vh,240px)]">
            {/* Corner Brackets */}
            <span className="absolute left-0 top-0 h-8 w-8 rounded-tl-xl border-l-4 border-t-4 border-[#FFD066]" />
            <span className="absolute right-0 top-0 h-8 w-8 rounded-tr-xl border-r-4 border-t-4 border-[#FFD066]" />
            <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-[#FFD066]" />
            <span className="absolute bottom-0 right-0 h-8 w-8 rounded-br-xl border-b-4 border-r-4 border-[#FFD066]" />
            {/* Scanning line */}
            <span
              style={{ top: `${scanLinePct}%` }}
              className="absolute inset-x-3 h-[2px] rounded-full bg-[#FFD066] shadow-[0_0_12px_#F5B942] transition-[top] duration-75 ease-linear"
            />
          </div>
        </div>
      )}

      {/* Error State Overlay */}
      {cameraError && (
        <div className="pointer-events-auto fixed inset-0 flex items-center justify-center p-5">
          <div className="w-full max-w-sm rounded-3xl border border-[#EF4444]/40 bg-[#111420]/95 p-5 text-center shadow-2xl">
            <p className="font-display text-base font-bold text-white">Camera Unavailable</p>
            <p className="mt-2 text-xs leading-relaxed text-[#FCA5A5]">{cameraError}</p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setRestartTick((t) => t + 1);
                }}
                className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#1B2032] text-xs font-bold text-white"
              >
                Retry Camera
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopCamera();
                  onClose();
                }}
                className="min-h-[42px] flex-1 rounded-xl bg-[#F5B942] text-xs font-bold text-[#08090F]"
              >
                Type Code
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Status & Manual Fallback */}
      <div className="pointer-events-auto fixed inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 bg-gradient-to-t from-[#05070C]/90 via-[#05070C]/55 to-transparent px-4 py-3">
        {invalidHint ? (
          <p className="rounded-xl border border-[#EF4444]/45 bg-[#450A0A]/85 px-3 py-1.5 text-center text-xs font-medium text-[#FECACA]">
            {invalidHint}
          </p>
        ) : (
          <p className="text-center text-xs font-medium text-white/90">
            {cameraReady ? 'Align the QR code inside the yellow frame' : 'Opening camera...'}
          </p>
        )}
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            stopCamera();
            onClose();
          }}
          className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-white/18 bg-[#121521]/90 px-4 text-xs font-semibold text-[#93C5FD]"
        >
          Type Room Code Instead
        </button>
      </div>
    </div>
  );
};
