import type * as CocoSsd from '@tensorflow-models/coco-ssd';

export interface DetectedRealObject {
  id: string;
  className: string; // raw COCO-SSD label (e.g. "chair", "bottle")
  label: string; // friendly display name (e.g. "Chair", "Bottle")
  score: number; // confidence 0..1
  bbox: [number, number, number, number]; // [x, y, width, height] in video pixel coords
}

export interface ScreenRect {
  left: number;
  top: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
}

// Classes we skip so keys/boxes hide inside physical objects, not people
const IGNORED_CLASSES = new Set(['person']);

let modelPromise: Promise<CocoSsd.ObjectDetection> | null = null;
let loadedModel: CocoSsd.ObjectDetection | null = null;

export function formatObjectLabel(className: string): string {
  return className
    .split(/[\s_]+/)
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

/**
 * Lazily loads TensorFlow.js + lightweight COCO-SSD (lite_mobilenet_v2) for
 * fast on-device real-object detection inside Android Chrome.
 */
export async function loadObjectScanner(): Promise<CocoSsd.ObjectDetection> {
  if (loadedModel) return loadedModel;
  if (!modelPromise) {
    modelPromise = (async () => {
      const tf = await import('@tensorflow/tfjs');
      await tf.ready();
      const cocoSsd = await import('@tensorflow-models/coco-ssd');
      const model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      loadedModel = model;
      return model;
    })().catch((err) => {
      modelPromise = null;
      throw err;
    });
  }
  return modelPromise;
}

export async function detectRealObjects(
  model: CocoSsd.ObjectDetection,
  video: HTMLVideoElement,
  minScore = 0.36
): Promise<DetectedRealObject[]> {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return [];
  }

  const predictions = await model.detect(video, 10, minScore);
  const results: DetectedRealObject[] = [];

  predictions.forEach((pred, idx) => {
    const className = pred.class.toLowerCase();
    if (IGNORED_CLASSES.has(className)) return;
    if (pred.score < minScore) return;

    const [x, y, w, h] = pred.bbox;
    if (w < 24 || h < 24) return;

    results.push({
      id: `${className}_${idx}`,
      className,
      label: formatObjectLabel(className),
      score: pred.score,
      bbox: [x, y, w, h],
    });
  });

  // Sort largest / highest confidence first for clean picking
  results.sort((a, b) => b.score - a.score);
  return results;
}

/**
 * Detects people inside the live camera feed for 1v1 PvP camera targeting.
 * Kept separate from detectRealObjects so Real Hunt & Hide & Seek hide strictly inside objects.
 */
export async function detectPeople(
  model: CocoSsd.ObjectDetection,
  video: HTMLVideoElement,
  minScore = 0.42
): Promise<DetectedRealObject[]> {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return [];
  }

  const predictions = await model.detect(video, 5, minScore);
  return predictions
    .filter((pred) => pred.class.toLowerCase() === 'person' && pred.score >= minScore)
    .map((pred, idx) => ({
      id: `person_${idx}`,
      className: 'person',
      label: 'Rival',
      score: pred.score,
      bbox: pred.bbox as [number, number, number, number],
    }))
    .sort((a, b) => b.score - a.score);
}

/**
 * Maps a bounding box from native video pixel dimensions into screen coordinates
 * matching `<video className="object-cover" />` accurately on any aspect ratio.
 */
export function mapBboxToCoverScreen(
  bbox: [number, number, number, number],
  videoWidth: number,
  videoHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  mirrored = false
): ScreenRect {
  const [x, y, w, h] = bbox;
  if (!videoWidth || !videoHeight) {
    return {
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      centerX: viewportWidth / 2,
      centerY: viewportHeight / 2,
    };
  }

  const videoAspect = videoWidth / videoHeight;
  const viewAspect = viewportWidth / Math.max(viewportHeight, 1);

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  if (viewAspect > videoAspect) {
    // Video fills width; cropped vertically
    scale = viewportWidth / videoWidth;
    offsetY = (viewportHeight - videoHeight * scale) / 2;
  } else {
    // Video fills height; cropped horizontally
    scale = viewportHeight / videoHeight;
    offsetX = (viewportWidth - videoWidth * scale) / 2;
  }

  let left = x * scale + offsetX;
  const top = y * scale + offsetY;
  const width = w * scale;
  const height = h * scale;

  if (mirrored) {
    left = viewportWidth - left - width;
  }

  return {
    left,
    top,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

/**
 * Returns true if the screen center crosshair (or a generous aim zone around it)
 * overlaps the given object's screen rectangle.
 */
export function isRectAimedAtCenter(
  rect: ScreenRect,
  viewportWidth: number,
  viewportHeight: number,
  padding = 28
): boolean {
  const cx = viewportWidth / 2;
  const cy = viewportHeight / 2;
  return (
    cx >= rect.left - padding &&
    cx <= rect.left + rect.width + padding &&
    cy >= rect.top - padding &&
    cy <= rect.top + rect.height + padding
  );
}

/**
 * Returns true if a movable reticle point (in screen pixels) lies inside
 * the detected person's bounding box (with optional aim padding).
 */
export function isPointInRect(
  px: number,
  py: number,
  rect: ScreenRect,
  padding = 18
): boolean {
  return (
    px >= rect.left - padding &&
    px <= rect.left + rect.width + padding &&
    py >= rect.top - padding &&
    py <= rect.top + rect.height + padding
  );
}

/**
 * Computes the anatomically calibrated head ellipse inside a COCO-SSD person box.
 * Adjusts for full-body vs waist-up / close-up camera frames so shots aimed at
 * the forehead, face, or jaw reliably register as HEADSHOT while chest & shoulder
 * hits remain normal body hits.
 */
export function getPersonHeadEllipse(rect: ScreenRect): {
  centerX: number;
  centerY: number;
  rx: number;
  ry: number;
  chinCutoffY: number;
} {
  const aspect = rect.height / Math.max(1, rect.width);
  const isHalfBody = aspect < 1.85;
  const centerY = rect.top + rect.height * (isHalfBody ? 0.165 : 0.125);
  const rx = Math.max(14, rect.width * (isHalfBody ? 0.255 : 0.235));
  const ry = Math.max(14, rect.height * (isHalfBody ? 0.138 : 0.112));
  const chinCutoffY = rect.top + rect.height * (isHalfBody ? 0.305 : 0.245);
  return { centerX: rect.centerX, centerY, rx, ry, chinCutoffY };
}

/**
 * Returns true if the reticle point lands on the detected person's head zone
 * (forehead, face, jaw), rejecting chest, shoulders, and torso shots.
 */
export function isPointInHeadZone(
  px: number,
  py: number,
  rect: ScreenRect,
  padding = 8
): boolean {
  if (rect.width <= 0 || rect.height <= 0) return false;
  const extra = Math.min(10, Math.max(0, padding));
  const head = getPersonHeadEllipse(rect);
  if (py > head.chinCutoffY + Math.min(6, extra * 0.5)) return false;
  const rx = head.rx + extra;
  const ry = head.ry + extra;
  const dx = (px - head.centerX) / rx;
  const dy = (py - head.centerY) / ry;
  return dx * dx + dy * dy <= 1;
}

