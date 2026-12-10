/// <reference lib="dom" />
import { QRScanError } from './errors';
import { scanImageData, type QRScanResult } from './decode';

/** Longest side (in pixels) to try, in order. Big phone photos read better when scaled down. */
const SIZES = [1200, 600, 1800];

/**
 * Reads a QR code from any drawable image (`<img>`, `<canvas>`, `ImageBitmap`, `<video>` frame).
 * Returns `null` when no code is found.
 */
export function scanQRFromSource(source: CanvasImageSource, sourceWidth: number, sourceHeight: number): QRScanResult | null {
  const longest = Math.max(sourceWidth, sourceHeight);
  const seen = new Set<number>();
  for (const size of SIZES) {
    const scale = Math.min(1, size / longest);
    const w = Math.max(1, Math.round(sourceWidth * scale));
    const h = Math.max(1, Math.round(sourceHeight * scale));
    if (seen.has(w)) continue;
    seen.add(w);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new QRScanError('SCANNER_UNAVAILABLE', 'This browser cannot read image pixels (no 2D canvas).');
    ctx.drawImage(source, 0, 0, w, h);
    const found = scanImageData(ctx.getImageData(0, 0, w, h).data, w, h);
    if (found) return found;
  }
  return null;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new QRScanError('SCAN_INVALID_IMAGE', 'The image could not be loaded.'));
    img.src = url;
  });
}

function readOrThrow(source: CanvasImageSource, w: number, h: number): QRScanResult {
  const found = scanQRFromSource(source, w, h);
  if (!found) throw new QRScanError('SCAN_NOT_FOUND', 'No QR code was found in the image.');
  return found;
}

/**
 * Reads the QR code in an uploaded image file (`<input type="file">`, drag and drop, or any `Blob`).
 * Rejects with `QRScanError`: `SCAN_INVALID_IMAGE` (not an image) or `SCAN_NOT_FOUND` (no code in it).
 */
export async function scanQRFromFile(file: Blob): Promise<QRScanResult> {
  if (file.type && !file.type.startsWith('image/')) throw new QRScanError('SCAN_INVALID_IMAGE', `"${file.type}" is not an image.`);
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | undefined;
    try {
      bitmap = await createImageBitmap(file);
    } catch {
      /* fall back to an <img> element below */
    }
    if (bitmap) {
      try {
        return readOrThrow(bitmap, bitmap.width, bitmap.height);
      } finally {
        bitmap.close();
      }
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    return readOrThrow(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reads the QR code in an image from a URL or data URL. Remote images need CORS headers. */
export async function scanQRFromUrl(url: string): Promise<QRScanResult> {
  const img = await loadImage(url);
  return readOrThrow(img, img.naturalWidth, img.naturalHeight);
}
