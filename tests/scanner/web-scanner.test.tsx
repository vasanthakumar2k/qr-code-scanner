// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { generateQR } from 'qr-gen-studio';
import { QRScanner, scanQRFromFile } from '../../src';
import { pngPixels } from '../helpers/decode';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// jsdom has no canvas, camera or image decoder, so these are stand-ins: a fake canvas that hands back the pixels of a
// generated QR code, a fake createImageBitmap, and a fake camera stream. They prove the component logic, not a real browser.
let pixels: { rgba: Uint8ClampedArray; w: number; h: number };
let blank = false;

beforeAll(async () => {
  const r = await generateQR({ type: 'url', data: 'https://example.com/scan', options: { format: 'png', width: 300 } });
  pixels = pngPixels(r.bytes!);
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return {
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: blank ? new Uint8ClampedArray(w * h * 4).fill(255) : pixels.rgba, width: w, height: h }),
    };
  } as never;
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { get: () => pixels.w, configurable: true });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { get: () => pixels.h, configurable: true });
  HTMLMediaElement.prototype.play = async () => undefined;
  (globalThis as { createImageBitmap?: unknown }).createImageBitmap = async () => ({ width: pixels.w, height: pixels.h, close: () => undefined });
});

afterEach(() => {
  blank = false;
  vi.restoreAllMocks();
});

const png = () => new File([new Uint8Array([1])], 'qr.png', { type: 'image/png' });

async function mount(node: React.ReactElement) {
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(node));
  return { host, unmount: () => act(async () => root.unmount()) };
}

const until = async (check: () => boolean) => {
  const end = Date.now() + 5000;
  while (!check() && Date.now() < end) await act(async () => new Promise((r) => setTimeout(r, 20)));
  expect(check()).toBe(true);
};

function fakeCamera() {
  const stop = vi.fn();
  const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  return { stop, getUserMedia };
}

describe('scanQRFromFile', () => {
  it('reads an uploaded image', async () => {
    const r = await scanQRFromFile(png());
    expect(r.text).toBe('https://example.com/scan');
    expect(r.parsed.type).toBe('url');
  });
  it('rejects non-images and images without a code', async () => {
    await expect(scanQRFromFile(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toMatchObject({ code: 'SCAN_INVALID_IMAGE' });
    blank = true;
    await expect(scanQRFromFile(png())).rejects.toMatchObject({ code: 'SCAN_NOT_FOUND' });
  });
});

describe('web QRScanner', () => {
  it('opens the camera, returns the first code, then stops the camera', async () => {
    const { stop, getUserMedia } = fakeCamera();
    const onScan = vi.fn();
    const { unmount } = await mount(<QRScanner onScan={onScan} mode="camera" />);
    await until(() => onScan.mock.calls.length > 0);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(onScan.mock.calls[0]![0]).toMatchObject({ text: 'https://example.com/scan', parsed: { type: 'url' } });
    await act(async () => new Promise((r) => setTimeout(r, 250)));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalled();
    await unmount();
  });

  it('keeps scanning in continuous mode and releases the camera on unmount', async () => {
    const { stop } = fakeCamera();
    const onScan = vi.fn();
    const { unmount } = await mount(<QRScanner onScan={onScan} mode="camera" continuous scansPerSecond={50} />);
    await until(() => onScan.mock.calls.length >= 2);
    await unmount();
    expect(stop).toHaveBeenCalled();
  });

  it('reports CAMERA_DENIED when permission is refused', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })) }, configurable: true });
    const onError = vi.fn();
    const { host } = await mount(<QRScanner onScan={vi.fn()} onError={onError} mode="camera" />);
    await until(() => onError.mock.calls.length > 0);
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'CAMERA_DENIED' });
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/denied/);
  });

  it('upload mode has no camera and reads a chosen image', async () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    const onScan = vi.fn();
    const onError = vi.fn();
    const { host } = await mount(<QRScanner onScan={onScan} onError={onError} mode="upload" />);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(host.querySelector('video')).toBeNull();
    const input = host.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [png()], configurable: true });
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
    await until(() => onScan.mock.calls.length > 0);
    expect(onScan.mock.calls[0]![0].text).toBe('https://example.com/scan');

    blank = true;
    Object.defineProperty(input, 'files', { value: [png()], configurable: true });
    await act(async () => input.dispatchEvent(new Event('change', { bubbles: true })));
    await until(() => onError.mock.calls.length > 0);
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'SCAN_NOT_FOUND' });
  });
});
