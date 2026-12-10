// Minimal typings for the two optional Expo modules used by the React Native scanner. The real types come from
// the packages in your app (`npx expo install expo-camera expo-image-picker`); only what this package calls is declared.
declare module 'expo-camera' {
  import type { ComponentType } from 'react';
  import type { StyleProp, ViewStyle } from 'react-native';
  export interface BarcodeScanningResult {
    type: string;
    data: string;
  }
  export interface CameraViewProps {
    style?: StyleProp<ViewStyle>;
    facing?: 'front' | 'back';
    barcodeScannerSettings?: { barcodeTypes: string[] };
    onBarcodeScanned?: (result: BarcodeScanningResult) => void;
  }
  export const CameraView: ComponentType<CameraViewProps> & {
    scanFromURLAsync(url: string, barcodeTypes?: string[]): Promise<BarcodeScanningResult[]>;
  };
  export function useCameraPermissions(): [{ granted: boolean; canAskAgain: boolean } | null, () => Promise<{ granted: boolean }>];
}
declare module 'expo-image-picker' {
  export function launchImageLibraryAsync(options?: { mediaTypes?: string[]; quality?: number }): Promise<{ canceled: boolean; assets: { uri: string }[] | null }>;
}
