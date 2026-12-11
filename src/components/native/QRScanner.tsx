import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { QRScanError } from '../../errors';
import { makeScanResult, type QRScanResult } from '../../decode';
import { getCameraView, nativeScanner, requestCameraPermission } from './bridge';

export interface QRScannerLabels {
  startCamera?: string;
  stopCamera?: string;
  upload?: string;
  idle?: string;
  permission?: string;
}

export interface QRScannerProps {
  /** Called with the decoded text and the parsed object. */
  onScan: (result: QRScanResult) => void;
  /** Called when camera permission is refused, or a picked image has no QR code. */
  onError?: (error: QRScanError) => void;
  /** `camera`, `upload`, or `both` (default). */
  mode?: 'camera' | 'upload' | 'both';
  /** Default `back`. */
  facing?: 'front' | 'back';
  /** Open the camera when the component mounts. Default `true`. */
  autoStart?: boolean;
  /** Keep scanning after a code is found. Default `false`: the camera closes after the first code. */
  continuous?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Replace the built-in texts (for translation). */
  labels?: QRScannerLabels;
}

const DEFAULT_LABELS: Required<QRScannerLabels> = {
  startCamera: 'Start camera',
  stopCamera: 'Stop camera',
  upload: 'Upload QR image',
  idle: 'Camera is off',
  permission: 'Camera permission is needed to scan.',
};

/**
 * React Native scanner: camera plus picking an image from the gallery. It uses the native module that ships inside this package
 * (Android CameraX + ZXing, iOS AVFoundation), so there is nothing else to install. Import it from `qr-scanner-studio/native`.
 * iOS needs `NSCameraUsageDescription` in Info.plist; Android adds the camera permission by itself.
 */
export function QRScanner(props: QRScannerProps) {
  const { onScan, onError, mode = 'both', facing = 'back', autoStart = true, continuous = false, style, labels } = props;
  const t = { ...DEFAULT_LABELS, ...labels };
  const useCamera = mode !== 'upload';
  const useUpload = mode !== 'camera';

  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const last = useRef({ text: '', at: 0 });

  const fail = useCallback(
    (error: QRScanError) => {
      setMessage(error.message);
      onError?.(error);
    },
    [onError],
  );

  const open = useCallback(async () => {
    setMessage(null);
    try {
      nativeScanner();
      if (!(await requestCameraPermission())) return fail(new QRScanError('CAMERA_DENIED', t.permission));
      setActive(true);
    } catch (e) {
      fail(e instanceof QRScanError ? e : new QRScanError('CAMERA_UNAVAILABLE', 'The camera could not be opened.'));
    }
  }, [fail, t.permission]);

  useEffect(() => {
    if (useCamera && autoStart) void open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onCode = ({ nativeEvent }: { nativeEvent: { data: string } }) => {
    const data = nativeEvent.data;
    const now = Date.now();
    if (data === last.current.text && now - last.current.at < 1500) return; // the camera reports the same code many times a second
    last.current = { text: data, at: now };
    if (!continuous) setActive(false);
    onScan(makeScanResult(data));
  };

  const pick = async () => {
    setMessage(null);
    try {
      const native = nativeScanner();
      const uri = await native.pickImage();
      if (!uri) return;
      const text = await native.decodeImage(uri);
      if (!text) return fail(new QRScanError('SCAN_NOT_FOUND', 'No QR code was found in the image.'));
      onScan(makeScanResult(text));
    } catch (e) {
      fail(e instanceof QRScanError ? e : new QRScanError('SCAN_INVALID_IMAGE', 'The image could not be read.'));
    }
  };

  const CameraView = active ? getCameraView() : null;

  const button: ViewStyle = { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, borderWidth: 1, borderColor: '#c7c7d1', backgroundColor: '#fff' };
  return (
    <View style={[{ gap: 10 }, style]}>
      {useCamera && (
        <View style={{ aspectRatio: 1, backgroundColor: '#111', borderRadius: 12, overflow: 'hidden', justifyContent: 'center' }}>
          {CameraView ? (
            <CameraView style={{ flex: 1 }} active facing={facing} onCode={onCode} />
          ) : (
            <Text style={{ color: '#fff', textAlign: 'center', padding: 16 }}>{t.idle}</Text>
          )}
        </View>
      )}
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {useCamera && (
          <Pressable accessibilityRole="button" style={button} onPress={() => (active ? setActive(false) : void open())}>
            <Text>{active ? t.stopCamera : t.startCamera}</Text>
          </Pressable>
        )}
        {useUpload && (
          <Pressable accessibilityRole="button" style={button} onPress={() => void pick()}>
            <Text>{t.upload}</Text>
          </Pressable>
        )}
      </View>
      {message && <Text accessibilityRole="alert" style={{ color: '#b00020' }}>{message}</Text>}
    </View>
  );
}
