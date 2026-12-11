// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { QRScanner } from '../../src/native';
import { native } from '../mocks/react-native';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Uses a stand-in for react-native and for this package's native module (tests/mocks). It checks our logic, not a device.
async function mount(node: React.ReactElement) {
  const host = document.createElement('div');
  const root = createRoot(host);
  await act(async () => root.render(node));
  return { host, root };
}
const click = (host: HTMLElement, label: RegExp) =>
  act(async () => {
    Array.from(host.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''))!.click();
  });
const reset = () => Object.assign(native, { available: true, granted: true, picked: 'file:///qr.png', decoded: null, onCode: undefined });

describe('native QRScanner', () => {
  it('opens the camera after permission and returns the first code once', async () => {
    reset();
    const onScan = vi.fn();
    const { host } = await mount(<QRScanner onScan={onScan} mode="camera" />);
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(host.querySelector('[data-rn="CameraView"]')).not.toBeNull();
    await act(async () => native.onCode!({ nativeEvent: { data: 'WIFI:T:WPA;S:Home;P:password123;;' } }));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan.mock.calls[0]![0]).toMatchObject({ text: 'WIFI:T:WPA;S:Home;P:password123;;', parsed: { type: 'wifi', data: { ssid: 'Home' } } });
    expect(host.querySelector('[data-rn="CameraView"]')).toBeNull();
  });

  it('reports CAMERA_DENIED and keeps the camera closed when permission is refused', async () => {
    reset();
    native.granted = false;
    const onError = vi.fn();
    const { host } = await mount(<QRScanner onScan={vi.fn()} onError={onError} mode="camera" />);
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'CAMERA_DENIED' });
    expect(host.querySelector('[data-rn="CameraView"]')).toBeNull();
  });

  it('reads an image picked from the gallery, and reports when there is no code', async () => {
    reset();
    const onScan = vi.fn();
    const onError = vi.fn();
    const { host } = await mount(<QRScanner onScan={onScan} onError={onError} mode="upload" />);
    expect(host.querySelector('[data-rn="CameraView"]')).toBeNull();
    native.decoded = 'https://example.com';
    await click(host, /upload/i);
    expect(onScan.mock.calls[0]![0]).toMatchObject({ text: 'https://example.com', parsed: { type: 'url' } });

    native.decoded = null;
    await click(host, /upload/i);
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'SCAN_NOT_FOUND' });

    native.picked = null; // the user cancelled the picker
    onError.mockClear();
    await click(host, /upload/i);
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports SCANNER_UNAVAILABLE when the native module is not linked (e.g. Expo Go)', async () => {
    reset();
    native.available = false;
    const onError = vi.fn();
    await mount(<QRScanner onScan={vi.fn()} onError={onError} mode="camera" />);
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'SCANNER_UNAVAILABLE' });
    reset();
  });
});
