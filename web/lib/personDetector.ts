import type { FaceDetector } from '@mediapipe/tasks-vision';

const MEDIAPIPE_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const BLAZE_FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const personCache = new Map<string, boolean>();
const inFlightDetection = new Map<string, Promise<boolean>>();
let detectorPromise: Promise<FaceDetector | null> | null = null;

async function getFaceDetector(): Promise<FaceDetector | null> {
  if (typeof window === 'undefined') return null;
  if (detectorPromise) return detectorPromise;

  detectorPromise = (async () => {
    try {
      const { FaceDetector: MPFaceDetector, FilesetResolver } = await import(
        '@mediapipe/tasks-vision'
      );
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_BASE);

      try {
        return await MPFaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: BLAZE_FACE_MODEL_URL,
            delegate: 'GPU',
          },
          runningMode: 'IMAGE',
          minDetectionConfidence: 0.4,
        });
      } catch {
        return await MPFaceDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: BLAZE_FACE_MODEL_URL,
            delegate: 'CPU',
          },
          runningMode: 'IMAGE',
          minDetectionConfidence: 0.4,
        });
      }
    } catch {
      return null;
    }
  })();

  return detectorPromise;
}

function loadImgForDetection(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

export function getCachedPersonDetection(
  sourceUrl: string
): boolean | undefined {
  return personCache.get(sourceUrl);
}

/**
 * Detects whether a photo contains a person/face using MediaPipe BlazeFace in browser.
 * Returns true if >=1 person/face is detected, false otherwise (cached per sourceUrl).
 */
export async function detectPersonInPhoto(
  sourceUrl: string,
  decodedObjectUrl?: string
): Promise<boolean> {
  const cached = personCache.get(sourceUrl);
  if (cached !== undefined) return cached;

  const existing = inFlightDetection.get(sourceUrl);
  if (existing) return existing;

  const task = (async (): Promise<boolean> => {
    try {
      const detector = await getFaceDetector();
      if (!detector) {
        personCache.set(sourceUrl, false);
        return false;
      }

      const img = await loadImgForDetection(decodedObjectUrl || sourceUrl);
      const rawW = img.naturalWidth || img.width || 640;
      const rawH = img.naturalHeight || img.height || 480;
      const scale = Math.min(1, 640 / Math.max(rawW, rawH));
      const w = Math.max(1, Math.round(rawW * scale));
      const h = Math.max(1, Math.round(rawH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        personCache.set(sourceUrl, false);
        return false;
      }
      ctx.drawImage(img, 0, 0, w, h);

      const res = detector.detect(canvas);
      const hasPerson = Array.isArray(res.detections) && res.detections.length > 0;
      personCache.set(sourceUrl, hasPerson);
      return hasPerson;
    } catch {
      personCache.set(sourceUrl, false);
      return false;
    } finally {
      inFlightDetection.delete(sourceUrl);
    }
  })();

  inFlightDetection.set(sourceUrl, task);
  return task;
}
