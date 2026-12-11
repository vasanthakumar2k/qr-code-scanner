import { NativeModules, PermissionsAndroid, Platform, requireNativeComponent, type StyleProp, type ViewStyle } from 'react-native';
import type { ComponentType } from 'react';
import { QRScanError } from '../../errors';

interface NativeScanner {
  requestCameraPermission?: () => Promise<boolean>;
  pickImage: () => Promise<string | null>;
  decodeImage: (uri: string) => Promise<string | null>;
}

export interface CameraViewProps {
  style?: StyleProp<ViewStyle>;
  active: boolean;
  facing: 'front' | 'back';
  onCode: (event: { nativeEvent: { data: string } }) => void;
}

const UNAVAILABLE =
  'The native scanner module is not linked. Rebuild the app (npx expo prebuild / npx expo run:android|ios, or a normal native rebuild). Expo Go cannot load it.';

/** The native module that ships inside this package (Android CameraX + ZXing, iOS AVFoundation + Core Image). */
export function nativeScanner(): NativeScanner {
  const mod = NativeModules.QRScannerStudio as NativeScanner | undefined;
  if (!mod) throw new QRScanError('SCANNER_UNAVAILABLE', UNAVAILABLE);
  return mod;
}

let cameraView: ComponentType<CameraViewProps> | undefined;
export function getCameraView(): ComponentType<CameraViewProps> {
  nativeScanner();
  return (cameraView ??= requireNativeComponent<CameraViewProps>('QRScannerStudioView'));
}

export async function requestCameraPermission(): Promise<boolean> {
  const mod = nativeScanner();
  if (Platform.OS === 'android') return (await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA)) === PermissionsAndroid.RESULTS.GRANTED;
  return (await mod.requestCameraPermission?.()) === true;
}
