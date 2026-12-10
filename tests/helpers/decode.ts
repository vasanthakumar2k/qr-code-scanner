import { inflateSync } from 'node:zlib';
import jsQR from 'jsqr';

export interface Decoded { text: string; bytes: Uint8Array }

function scan(rgba: Uint8ClampedArray, w: number, h: number): Decoded | null {
  const r = jsQR(rgba, w, h, { inversionAttempts: 'dontInvert' });
  return r ? { text: r.data, bytes: Uint8Array.from(r.binaryData) } : null;
}

/** Decodes our 1-bit indexed PNG with node's zlib, then reads it with jsQR (independent decoder). */
export function decodePng(png: Uint8Array): Decoded | null {
  const { rgba, w, h } = pngPixels(png);
  return scan(rgba, w, h);
}

/** RGBA pixels of our PNG output (transparent pixels composited on white). */
export function pngPixels(png: Uint8Array): { rgba: Uint8ClampedArray; w: number; h: number } {
  const buf = Buffer.from(png);
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('not a PNG');
  let o = 8;
  let w = 0;
  let h = 0;
  const idat: Buffer[] = [];
  let plte = Buffer.alloc(0);
  let trns = Buffer.alloc(0);
  while (o < buf.length) {
    const len = buf.readUInt32BE(o);
    const type = buf.subarray(o + 4, o + 8).toString('latin1');
    const data = buf.subarray(o + 8, o + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 1 || data[9] !== 3) throw new Error('unexpected PNG format');
    }
    if (type === 'PLTE') plte = Buffer.from(data);
    if (type === 'tRNS') trns = Buffer.from(data);
    if (type === 'IDAT') idat.push(Buffer.from(data));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rowBytes = Math.ceil(w / 8);
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    if (raw[y * (rowBytes + 1)] !== 0) throw new Error('unexpected filter');
    for (let x = 0; x < w; x++) {
      const bit = (raw[y * (rowBytes + 1) + 1 + (x >> 3)]! >> (7 - (x & 7))) & 1;
      const i = (y * w + x) * 4;
      // jsQR needs an opaque image, so composite transparent pixels on white.
      const a = trns[bit] ?? 255;
      for (let c = 0; c < 3; c++) rgba[i + c] = Math.round((plte[bit * 3 + c]! * a + 255 * (255 - a)) / 255);
      rgba[i + 3] = 255;
    }
  }
  return { rgba, w, h };
}

/** Rasterises our SVG (rect + path of `M x y h n v1 h-n z` runs) and reads it with jsQR. */
export function decodeSvg(svg: string, scale = 6): Decoded | null {
  const vb = /viewBox="0 0 (\d+) \d+"/.exec(svg);
  if (!vb) throw new Error('no viewBox');
  const total = Number(vb[1]);
  const size = total * scale;
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
  const d = /<path[^>]* d="([^"]*)"/.exec(svg)?.[1] ?? '';
  const re = /M(\d+) (\d+)h(\d+)v1h-\d+z/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(d))) {
    const [x, y, n] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let py = y * scale; py < (y + 1) * scale; py++)
      for (let px = x * scale; px < (x + n) * scale; px++) {
        const i = (py * size + px) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = 0;
      }
  }
  return scan(rgba, size, size);
}
