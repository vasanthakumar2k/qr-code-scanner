import jsQR from 'jsqr';
import { utf8Encode } from './bytes';
import { parseQRData, type ParsedQR } from './parse';

export interface QRScanResult {
  /** The exact text inside the QR code. */
  text: string;
  /** The raw bytes of the payload (useful for binary codes). */
  bytes: Uint8Array;
  /** The text turned into a typed object: `{ type: 'wifi', data: { ssid, ... }, raw }`. */
  parsed: ParsedQR;
  /** Where the code was found in the image, in pixels. Not available from the React Native scanner. */
  location?: { topLeft: Point; topRight: Point; bottomLeft: Point; bottomRight: Point };
}

interface Point {
  x: number;
  y: number;
}

/** Builds a result from text alone (used by the React Native scanner, where the platform does the decoding). */
export function makeScanResult(text: string, bytes?: Uint8Array): QRScanResult {
  const data = bytes ?? utf8Encode(text);
  return { text, bytes: data, parsed: parseQRData(text) };
}

/** Reads a QR code from raw RGBA pixels. Returns `null` when there is none. Inverted (light on dark) codes are read too. */
export function scanImageData(pixels: Uint8ClampedArray, width: number, height: number): QRScanResult | null {
  const r = jsQR(pixels, width, height, { inversionAttempts: 'attemptBoth' });
  if (!r) return null;
  return { ...makeScanResult(r.data, Uint8Array.from(r.binaryData)), location: { topLeft: r.location.topLeftCorner, topRight: r.location.topRightCorner, bottomLeft: r.location.bottomLeftCorner, bottomRight: r.location.bottomRightCorner } };
}
