import type {
  Detection,
  FaceDetector,
  ImageEmbedder,
} from '@mediapipe/tasks-vision';
import { resolveDecodedMedia } from './mediaCodec';

const MEDIAPIPE_WASM_BASE =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const BLAZE_FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
const IMAGE_EMBEDDER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_embedder/mobilenet_v3_small/float32/1/mobilenet_v3_small.tflite';

export type FaceMatchSensitivity = 'strict' | 'balanced' | 'broad';

export const FACE_MATCH_THRESHOLDS: Record<FaceMatchSensitivity, number> = {
  strict: 0.66,
  balanced: 0.58,
  broad: 0.50,
};

export interface FaceDescriptor {
  /** L2-normalized visual appearance embedding from MobileNetV3 (or gradient fallback) */
  embedding: Float32Array;
  /** Compact L2-normalized geometric ratios from 6 facial keypoints (eyes, nose, mouth, ears) */
  geometry: Float32Array | null;
  usedNeuralEmbedder: boolean;
}

export interface PhotoFaceScore {
  photoId: string;
  score: number;
  faceCount: number;
}

export interface ScannedPhotoInput {
  id: string;
  image_url: string;
  thumb_url?: string | null;
}

let visionRuntimePromise: Promise<{
  detector: FaceDetector | null;
  embedder: ImageEmbedder | null;
}> | null = null;

// Cache extracted face descriptors per photoId so re-running or changing sensitivity is instant
const photoFaceDescriptorCache = new Map<string, FaceDescriptor[]>();

async function getVisionModels(): Promise<{
  detector: FaceDetector | null;
  embedder: ImageEmbedder | null;
}> {
  if (typeof window === 'undefined') {
    return { detector: null, embedder: null };
  }
  if (visionRuntimePromise) return visionRuntimePromise;

  visionRuntimePromise = (async () => {
    try {
      const {
        FaceDetector: MPFaceDetector,
        ImageEmbedder: MPImageEmbedder,
        FilesetResolver,
      } = await import('@mediapipe/tasks-vision');

      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_BASE);

      const loadDetector = async (): Promise<FaceDetector | null> => {
        try {
          return await MPFaceDetector.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: BLAZE_FACE_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'IMAGE',
            minDetectionConfidence: 0.42,
          });
        } catch {
          try {
            return await MPFaceDetector.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: BLAZE_FACE_MODEL_URL,
                delegate: 'CPU',
              },
              runningMode: 'IMAGE',
              minDetectionConfidence: 0.42,
            });
          } catch {
            return null;
          }
        }
      };

      const loadEmbedder = async (): Promise<ImageEmbedder | null> => {
        try {
          return await MPImageEmbedder.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: IMAGE_EMBEDDER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'IMAGE',
            l2Normalize: true,
            quantize: false,
          });
        } catch {
          try {
            return await MPImageEmbedder.createFromOptions(vision, {
              baseOptions: {
                modelAssetPath: IMAGE_EMBEDDER_MODEL_URL,
                delegate: 'CPU',
              },
              runningMode: 'IMAGE',
              l2Normalize: true,
              quantize: false,
            });
          } catch {
            return null;
          }
        }
      };

      const [detector, embedder] = await Promise.all([
        loadDetector(),
        loadEmbedder(),
      ]);

      return { detector, embedder };
    } catch {
      return { detector: null, embedder: null };
    }
  })();

  return visionRuntimePromise;
}

function l2Normalize(vec: Float32Array): Float32Array {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-8) return vec;
  const out = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = vec[i] / norm;
  }
  return out;
}

function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom <= 1e-8) return 0;
  return dot / denom;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function renderNormalizedSourceCanvas(
  img: HTMLImageElement,
  maxEdge = 720
): HTMLCanvasElement | null {
  const rawW = img.naturalWidth || img.width || 0;
  const rawH = img.naturalHeight || img.height || 0;
  if (rawW === 0 || rawH === 0) return null;

  const scale = Math.min(1, maxEdge / Math.max(rawW, rawH));
  const w = Math.max(1, Math.round(rawW * scale));
  const h = Math.max(1, Math.round(rawH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas;
}

/**
 * Computes a compact L2-normalized facial landmark ratio descriptor from BlazeFace's 6 keypoints:
 * 0: rightEye, 1: leftEye, 2: noseTip, 3: mouthCenter, 4: rightEar, 5: leftEar.
 */
function extractKeypointGeometry(
  det: Detection,
  imgW: number,
  imgH: number
): Float32Array | null {
  const kps = det.keypoints;
  if (!kps || kps.length < 4) return null;

  const rightEye = { x: kps[0].x * imgW, y: kps[0].y * imgH };
  const leftEye = { x: kps[1].x * imgW, y: kps[1].y * imgH };
  const nose = { x: kps[2].x * imgW, y: kps[2].y * imgH };
  const mouth = { x: kps[3].x * imgW, y: kps[3].y * imgH };

  const eyeDist = Math.hypot(leftEye.x - rightEye.x, leftEye.y - rightEye.y);
  if (eyeDist < 4) return null;

  const midEye = {
    x: (rightEye.x + leftEye.x) * 0.5,
    y: (rightEye.y + leftEye.y) * 0.5,
  };
  const eyeToNose = Math.hypot(nose.x - midEye.x, nose.y - midEye.y) / eyeDist;
  const eyeToMouth =
    Math.hypot(mouth.x - midEye.x, mouth.y - midEye.y) / eyeDist;
  const noseToMouth = Math.hypot(mouth.x - nose.x, mouth.y - nose.y) / eyeDist;
  const rightEyeToNose =
    Math.hypot(nose.x - rightEye.x, nose.y - rightEye.y) / eyeDist;
  const leftEyeToNose =
    Math.hypot(nose.x - leftEye.x, nose.y - leftEye.y) / eyeDist;
  const bbox = det.boundingBox;
  const aspect =
    bbox && bbox.height > 0 ? bbox.width / bbox.height : 0.85;

  const raw = new Float32Array([
    eyeToNose,
    eyeToMouth,
    noseToMouth,
    (rightEyeToNose + leftEyeToNose) * 0.5,
    aspect,
  ]);
  return l2Normalize(raw);
}

/**
 * Crops and eye-aligns a detected face into a crisp 224x224 portrait patch.
 */
function cropAlignedFaceCanvas(
  sourceCanvas: HTMLCanvasElement,
  det: Detection
): HTMLCanvasElement | null {
  const bbox = det.boundingBox;
  if (!bbox || bbox.width < 12 || bbox.height < 12) return null;

  const size = 224;
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = size;
  faceCanvas.height = size;
  const ctx = faceCanvas.getContext('2d');
  if (!ctx) return null;

  const cx = bbox.originX + bbox.width * 0.5;
  const cy = bbox.originY + bbox.height * 0.48;
  const cropSpan = Math.max(bbox.width, bbox.height) * 1.28;

  // Compute gentle roll angle from eyes if both eye keypoints exist
  let angle = 0;
  if (det.keypoints && det.keypoints.length >= 2) {
    const rEyeX = det.keypoints[0].x * sourceCanvas.width;
    const rEyeY = det.keypoints[0].y * sourceCanvas.height;
    const lEyeX = det.keypoints[1].x * sourceCanvas.width;
    const lEyeY = det.keypoints[1].y * sourceCanvas.height;
    const rawAngle = Math.atan2(lEyeY - rEyeY, lEyeX - rEyeX);
    // Clamp extreme angles (profile/occluded faces)
    if (Math.abs(rawAngle) < 0.7) {
      angle = rawAngle;
    }
  }

  ctx.save();
  ctx.fillStyle = '#111110';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2, size / 2);
  if (angle !== 0) {
    ctx.rotate(-angle);
  }
  const drawScale = size / cropSpan;
  ctx.scale(drawScale, drawScale);
  ctx.drawImage(sourceCanvas, -cx, -cy);
  ctx.restore();

  return faceCanvas;
}

/**
 * Fallback deterministic visual descriptor (luminance + Sobel edge histogram on 16x16 face grid)
 * used only if MobileNetV3 TFLite fails to load.
 */
function computeFallbackPatchEmbedding(
  faceCanvas: HTMLCanvasElement
): Float32Array {
  const grid = 16;
  const small = document.createElement('canvas');
  small.width = grid;
  small.height = grid;
  const ctx = small.getContext('2d');
  if (!ctx) return new Float32Array(1);
  ctx.drawImage(faceCanvas, 0, 0, grid, grid);
  const { data } = ctx.getImageData(0, 0, grid, grid);

  const luma = new Float32Array(grid * grid);
  let mean = 0;
  for (let i = 0; i < grid * grid; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[i] = y;
    mean += y;
  }
  mean /= luma.length;

  // Mean-centered luminance + horizontal/vertical gradients for illumination invariance
  const vec = new Float32Array(grid * grid * 2);
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const idx = y * grid + x;
      vec[idx] = (luma[idx] - mean) / 255;
      const dx = x + 1 < grid ? luma[idx + 1] - luma[idx] : 0;
      const dy = y + 1 < grid ? luma[idx + grid] - luma[idx] : 0;
      vec[grid * grid + idx] = Math.hypot(dx, dy) / 255;
    }
  }
  return l2Normalize(vec);
}

function extractDescriptorsFromCanvas(
  sourceCanvas: HTMLCanvasElement,
  detector: FaceDetector,
  embedder: ImageEmbedder | null
): FaceDescriptor[] {
  const detectionResult = detector.detect(sourceCanvas);
  const detections = detectionResult?.detections ?? [];
  if (detections.length === 0) return [];

  // Sort largest/most prominent faces first and cap at 12 per photo for speed
  const sorted = [...detections]
    .filter((d) => d.boundingBox && d.boundingBox.width >= 16 && d.boundingBox.height >= 16)
    .sort((a, b) => {
      const areaA = (a.boundingBox?.width ?? 0) * (a.boundingBox?.height ?? 0);
      const areaB = (b.boundingBox?.width ?? 0) * (b.boundingBox?.height ?? 0);
      return areaB - areaA;
    })
    .slice(0, 12);

  const descriptors: FaceDescriptor[] = [];
  for (const det of sorted) {
    const faceCanvas = cropAlignedFaceCanvas(sourceCanvas, det);
    if (!faceCanvas) continue;

    let embedding: Float32Array | null = null;
    let usedNeuralEmbedder = false;
    if (embedder) {
      try {
        const res = embedder.embed(faceCanvas);
        const raw = res?.embeddings?.[0]?.floatEmbedding;
        if (raw && raw.length > 0) {
          embedding = l2Normalize(new Float32Array(raw));
          usedNeuralEmbedder = true;
        }
      } catch {
        embedding = null;
      }
    }

    if (!embedding) {
      embedding = computeFallbackPatchEmbedding(faceCanvas);
    }

    const geometry = extractKeypointGeometry(
      det,
      sourceCanvas.width,
      sourceCanvas.height
    );

    descriptors.push({
      embedding,
      geometry,
      usedNeuralEmbedder,
    });
  }

  return descriptors;
}

export function compareFaceDescriptors(
  selfie: FaceDescriptor,
  candidate: FaceDescriptor
): number {
  if (selfie.usedNeuralEmbedder !== candidate.usedNeuralEmbedder) {
    return 0;
  }
  const visualSim = cosineSimilarity(selfie.embedding, candidate.embedding);
  if (selfie.geometry && candidate.geometry) {
    const geoSim = cosineSimilarity(selfie.geometry, candidate.geometry);
    return visualSim * 0.85 + geoSim * 0.15;
  }
  return visualSim;
}

/**
 * Extracts the primary face descriptor from a guest's selfie Blob / File / ObjectURL.
 */
export async function extractSelfieDescriptor(
  selfieSource: Blob | File
): Promise<{ descriptor: FaceDescriptor | null; error?: string }> {
  const { detector, embedder } = await getVisionModels();
  if (!detector) {
    return {
      descriptor: null,
      error:
        'Không thể khởi tạo AI nhận diện khuôn mặt trên trình duyệt này. Kiểm tra kết nối mạng và thử lại.',
    };
  }

  const objUrl = window.URL.createObjectURL(selfieSource);
  try {
    const img = await loadImageElement(objUrl);
    const canvas = renderNormalizedSourceCanvas(img, 720);
    if (!canvas) {
      return {
        descriptor: null,
        error: 'Không đọc được ảnh selfie. Vui lòng chọn ảnh rõ mặt hơn.',
      };
    }

    const descriptors = extractDescriptorsFromCanvas(canvas, detector, embedder);
    if (descriptors.length === 0) {
      return {
        descriptor: null,
        error:
          'Không tìm thấy khuôn mặt rõ ràng trong ảnh selfie. Hãy chụp chính diện, đủ sáng và không đeo khẩu trang.',
      };
    }

    return { descriptor: descriptors[0] };
  } catch {
    return {
      descriptor: null,
      error: 'Không xử lý được ảnh selfie. Vui lòng thử chọn ảnh khác.',
    };
  } finally {
    window.URL.revokeObjectURL(objUrl);
  }
}

/**
 * Scans all event photos in the browser (using lightweight thumb_url when available),
 * caches extracted face descriptors per photoId, and returns similarity scores.
 */
export async function scanGalleryForFaceMatches(
  selfieDescriptor: FaceDescriptor,
  photos: ScannedPhotoInput[],
  options?: {
    signal?: AbortSignal;
    onProgress?: (scanned: number, total: number, matchedSoFar: number) => void;
    threshold?: number;
  }
): Promise<PhotoFaceScore[]> {
  const { detector, embedder } = await getVisionModels();
  if (!detector) return [];

  const total = photos.length;
  const threshold = options?.threshold ?? FACE_MATCH_THRESHOLDS.balanced;
  const scores: PhotoFaceScore[] = [];
  let scanned = 0;
  let matchedSoFar = 0;

  let cursor = 0;
  const concurrency = 3;

  const worker = async () => {
    while (cursor < total) {
      if (options?.signal?.aborted) return;
      const idx = cursor++;
      const photo = photos[idx];

      try {
        let descriptors = photoFaceDescriptorCache.get(photo.id);
        if (!descriptors) {
          const targetUrl = photo.thumb_url || photo.image_url;
          const resolved = await resolveDecodedMedia(
            targetUrl,
            `scan_${photo.id}.jpg`,
            {
              priority: 'normal',
              signal: options?.signal,
              generatePreview: false,
            }
          );
          if (options?.signal?.aborted) return;

          const img = await loadImageElement(resolved.objectUrl);
          const canvas = renderNormalizedSourceCanvas(img, 640);
          descriptors = canvas
            ? extractDescriptorsFromCanvas(canvas, detector, embedder)
            : [];
          photoFaceDescriptorCache.set(photo.id, descriptors);
        }

        let bestScore = 0;
        for (const face of descriptors) {
          const sim = compareFaceDescriptors(selfieDescriptor, face);
          if (sim > bestScore) bestScore = sim;
        }

        if (descriptors.length > 0) {
          scores.push({
            photoId: photo.id,
            score: bestScore,
            faceCount: descriptors.length,
          });
          if (bestScore >= threshold) {
            matchedSoFar += 1;
          }
        }
      } catch {
        // Ignore individual photo fetch/decode failures so scan never halts
      } finally {
        scanned += 1;
        options?.onProgress?.(scanned, total, matchedSoFar);
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(concurrency, total) }, () => worker())
  );

  scores.sort((a, b) => b.score - a.score);
  return scores;
}

export function filterFaceScoresBySensitivity(
  scores: PhotoFaceScore[],
  sensitivity: FaceMatchSensitivity
): string[] {
  const threshold = FACE_MATCH_THRESHOLDS[sensitivity];
  return scores
    .filter((entry) => entry.score >= threshold)
    .map((entry) => entry.photoId);
}
