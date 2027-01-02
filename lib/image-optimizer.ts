/**
 * Client-side automatic image optimizer for Project Hub uploads.
 * Resizes and encodes large photos/screenshots (up to 50 MB) into compact WebP (~10–25 KB)
 * before uploading to the server, keeping zero server load and fast chat rendering.
 */

export interface OptimizedImageResult {
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  wasOptimized: boolean;
}

const MAX_RAW_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB raw input limit
const TARGET_MAX_BYTES = 18 * 1024; // Aim aggressively near 10–18 KB

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image file"));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function toWebpFilename(originalName: string, mimeType: string): string {
  const base = originalName.replace(/\.[^/.]+$/, "") || "image";
  const ext = mimeType === "image/webp" ? "webp" : "jpg";
  return `${base}.${ext}`;
}

export async function optimizeImageForUpload(file: File): Promise<OptimizedImageResult> {
  const originalBytes = file.size;

  // Leave non-image files and animated GIFs untouched
  if (!file.type.startsWith("image/") || file.type === "image/gif") {
    return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
  }

  // Already super tiny (<= 15 KB)
  if (originalBytes <= 15 * 1024) {
    return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
  }

  if (originalBytes > MAX_RAW_IMAGE_BYTES) {
    throw new Error(`${file.name} exceeds 50 MB raw image limit.`);
  }

  try {
    const img = await loadImageElement(file);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
    }

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
    }

    // Check WebP encoding support once via small probe; fallback to JPEG
    const preferredMime = "image/webp";
    const dimensionSteps = [960, 720, 560, 440, 360];
    const qualitySteps = [0.68, 0.54, 0.42, 0.32, 0.24, 0.18];

    let bestBlob: Blob | null = null;
    let bestMime = preferredMime;

    for (const maxEdge of dimensionSteps) {
      const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const quality of qualitySteps) {
        let blob = await canvasToBlob(canvas, preferredMime, quality);
        let usedMime = preferredMime;
        if (!blob || blob.type !== preferredMime) {
          blob = await canvasToBlob(canvas, "image/jpeg", quality);
          usedMime = "image/jpeg";
        }
        if (!blob) continue;

        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob;
          bestMime = usedMime;
        }

        if (blob.size <= TARGET_MAX_BYTES) {
          const optimizedFile = new File(
            [blob],
            toWebpFilename(file.name, usedMime),
            { type: usedMime, lastModified: Date.now() }
          );
          return {
            file: optimizedFile,
            originalBytes,
            optimizedBytes: optimizedFile.size,
            wasOptimized: optimizedFile.size < originalBytes,
          };
        }
      }
    }

    if (bestBlob && bestBlob.size < originalBytes) {
      const optimizedFile = new File(
        [bestBlob],
        toWebpFilename(file.name, bestMime),
        { type: bestMime, lastModified: Date.now() }
      );
      return {
        file: optimizedFile,
        originalBytes,
        optimizedBytes: optimizedFile.size,
        wasOptimized: true,
      };
    }

    return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
  } catch {
    return { file, originalBytes, optimizedBytes: originalBytes, wasOptimized: false };
  }
}
