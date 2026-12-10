import { useState } from 'react';

// Stand-in for expo-camera so the native scanner can be rendered in Node tests. NOT a device test.
export const state = {
  granted: false,
  scanned: [] as { type: string; data: string }[],
  onBarcodeScanned: undefined as undefined | ((r: { type: string; data: string }) => void),
};

export function useCameraPermissions(): [{ granted: boolean; canAskAgain: boolean }, () => Promise<{ granted: boolean }>] {
  const [granted, setGranted] = useState(state.granted);
  return [
    { granted, canAskAgain: true },
    async () => {
      state.granted = true;
      setGranted(true);
      return { granted: true };
    },
  ];
}

export function CameraView({ onBarcodeScanned }: { onBarcodeScanned?: (r: { type: string; data: string }) => void }) {
  state.onBarcodeScanned = onBarcodeScanned;
  return <div data-rn="CameraView" />;
}
CameraView.scanFromURLAsync = async (_url: string, _types?: string[]) => state.scanned;
