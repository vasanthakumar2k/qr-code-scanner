import { describe, expect, it } from 'vitest';
import { generateQR } from 'qr-gen-studio';
import { scanImageData } from '../../src/decode';
import { pngPixels } from '../helpers/decode';

const read = async (input: Parameters<typeof generateQR>[0]) => {
  const r = await generateQR({ ...input, options: { format: 'png', width: 300, ...(input.options ?? {}) } } as Parameters<typeof generateQR>[0]);
  const { rgba, w, h } = pngPixels(r.bytes!);
  return { r, found: scanImageData(rgba, w, h) };
};

describe('scanImageData', () => {
  it('returns the data inside a generated code, with the parsed object', async () => {
    const { found } = await read({ type: 'wifi', data: { ssid: 'Office_WiFi', password: 'Office@123', security: 'WPA' } });
    expect(found?.text).toBe('WIFI:T:WPA;S:Office_WiFi;P:Office@123;;');
    expect(found?.parsed).toMatchObject({ type: 'wifi', data: { ssid: 'Office_WiFi', password: 'Office@123', security: 'WPA' } });
    expect(found?.location?.topLeft).toHaveProperty('x');
  });

  it('reads Unicode text and binary bytes', async () => {
    expect((await read({ type: 'text', data: 'வணக்கம் 🙂' })).found?.text).toBe('வணக்கம் 🙂');
    const { found } = await read({ type: 'binary', data: new Uint8Array([0, 1, 2, 254, 255]) });
    expect(Array.from(found!.bytes)).toEqual([0, 1, 2, 254, 255]);
  });

  it('reads light-on-dark (inverted) codes', async () => {
    const { r } = await read({ type: 'text', data: 'inverted' });
    const { rgba, w, h } = pngPixels(r.bytes!);
    for (let i = 0; i < rgba.length; i += 4) for (let c = 0; c < 3; c++) rgba[i + c] = 255 - rgba[i + c]!;
    expect(scanImageData(rgba, w, h)?.text).toBe('inverted');
  });

  it('returns null when there is no code', () => {
    expect(scanImageData(new Uint8ClampedArray(100 * 100 * 4).fill(255), 100, 100)).toBeNull();
  });
});
