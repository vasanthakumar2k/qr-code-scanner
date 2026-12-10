// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { QRScanner } from '../../src/native';
import { state } from '../mocks/expo-camera';
import { picked } from '../mocks/expo-image-picker';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Uses stand-ins for react-native, expo-camera and expo-image-picker (tests/mocks). It checks our logic, not a device.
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

describe('native QRScanner', () => {
  it('opens the camera after permission and returns the first code once', async () => {
    state.granted = false;
    const onScan = vi.fn();
    const { host } = await mount(<QRScanner onScan={onScan} mode="camera" />);
    await act(async () => new Promise((r) => setTimeout(r, 10)));
    expect(host.querySelector('[data-rn="CameraView"]')).not.toBeNull();
    await act(async () => state.onBarcodeScanned!({ type: 'qr', data: 'WIFI:T:WPA;S:Home;P:password123;;' }));
    expect(onScan).toHaveBeenCalledTimes(1);
    expect(onScan.mock.calls[0]![0]).toMatchObject({ text: 'WIFI:T:WPA;S:Home;P:password123;;', parsed: { type: 'wifi', data: { ssid: 'Home' } } });
    expect(host.querySelector('[data-rn="CameraView"]')).toBeNull();
  });

  it('reads an image picked from the gallery, and reports when there is no code', async () => {
    const onScan = vi.fn();
    const onError = vi.fn();
    const { host } = await mount(<QRScanner onScan={onScan} onError={onError} mode="upload" />);
    expect(host.querySelector('[data-rn="CameraView"]')).toBeNull();
    state.scanned = [{ type: 'qr', data: 'https://example.com' }];
    await click(host, /upload/i);
    expect(onScan.mock.calls[0]![0]).toMatchObject({ text: 'https://example.com', parsed: { type: 'url' } });

    state.scanned = [];
    await click(host, /upload/i);
    expect(onError.mock.calls[0]![0]).toMatchObject({ code: 'SCAN_NOT_FOUND' });

    picked.result = { canceled: true, assets: null };
    onError.mockClear();
    await click(host, /upload/i);
    expect(onError).not.toHaveBeenCalled();
    picked.result = { canceled: false, assets: [{ uri: 'file:///qr.png' }] };
  });
});
