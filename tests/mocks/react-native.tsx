// Minimal stand-in for react-native so the native component can be rendered in Node tests.
// It renders View / Image as DOM elements that keep their props visible. This is NOT a device test.
import type { ReactNode } from 'react';

type Style = Record<string, unknown> | Array<Record<string, unknown> | undefined> | undefined;
const flat = (s: Style): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : (s ?? {}));

export function View({ style, children, ...rest }: { style?: Style; children?: ReactNode; [k: string]: unknown }) {
  return (
    <div data-rn="View" data-style={JSON.stringify(flat(style))} data-role={rest.accessibilityRole as string} aria-label={rest.accessibilityLabel as string}>
      {children}
    </div>
  );
}

export function Image({ source, style, resizeMode }: { source: unknown; style?: Style; resizeMode?: string }) {
  const src = typeof source === 'object' && source !== null && 'uri' in source ? (source as { uri: string }).uri : `asset:${String(source)}`;
  return <img data-rn="Image" src={src} data-style={JSON.stringify(flat(style))} data-resize={resizeMode} alt="" />;
}

export function Text({ children, style, ...rest }: { children?: ReactNode; style?: Style; [k: string]: unknown }) {
  return (
    <span data-rn="Text" data-style={JSON.stringify(flat(style))} data-role={rest.accessibilityRole as string}>
      {children}
    </span>
  );
}

export function Pressable({ children, onPress, style, ...rest }: { children?: ReactNode; onPress?: () => void; style?: Style; [k: string]: unknown }) {
  return (
    <button data-rn="Pressable" data-role={rest.accessibilityRole as string} onClick={() => onPress?.()} style={undefined} data-style={JSON.stringify(flat(style))}>
      {children}
    </button>
  );
}

// Stand-in for the native module and camera view that ship in this package. NOT a device test.
export const native = {
  available: true,
  granted: true,
  picked: 'file:///qr.png' as string | null,
  decoded: null as string | null,
  onCode: undefined as undefined | ((e: { nativeEvent: { data: string } }) => void),
};

export const Platform = { OS: 'ios' as 'ios' | 'android' };
export const PermissionsAndroid = { PERMISSIONS: { CAMERA: 'camera' }, RESULTS: { GRANTED: 'granted' }, request: async () => 'granted' };

export const NativeModules = {
  get QRScannerStudio() {
    return native.available
      ? {
          requestCameraPermission: async () => native.granted,
          pickImage: async () => native.picked,
          decodeImage: async (_uri: string) => native.decoded,
        }
      : undefined;
  },
};

export function requireNativeComponent(_name: string) {
  return function QRScannerStudioView({ onCode }: { onCode?: (e: { nativeEvent: { data: string } }) => void }) {
    native.onCode = onCode;
    return <div data-rn="CameraView" />;
  };
}
