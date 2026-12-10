/// <reference lib="dom" />
import type { CSSProperties } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { QRScanError } from '../../errors';
import { scanImageData, type QRScanResult } from '../../decode';
import { scanQRFromFile } from '../../web';

export interface QRScannerLabels {
  startCamera?: string;
  stopCamera?: string;
  upload?: string;
  idle?: string;
  starting?: string;
  scanning?: string;
}

export interface QRScannerProps {
  /** Called with the decoded text and the parsed object. */
  onScan: (result: QRScanResult) => void;
  /** Called when the camera is denied or unavailable, or an uploaded image has no QR code. */
  onError?: (error: QRScanError) => void;
  /** `camera`, `upload`, or `both` (default). */
  mode?: 'camera' | 'upload' | 'both';
  /** Which camera to open. Default `environment` (the back camera on phones). */
  facingMode?: 'environment' | 'user';
  /** Open the camera as soon as the component mounts. Default `true` (when the mode includes the camera). */
  autoStart?: boolean;
  /** Keep scanning after a code is found. Default `false`: the camera stops after the first code. */
  continuous?: boolean;
  /** Camera scans per second. Default 10. */
  scansPerSecond?: number;
  className?: string;
  style?: CSSProperties;
  /** Replace the built-in texts (for translation). */
  labels?: QRScannerLabels;
}

type Status = 'idle' | 'starting' | 'scanning';

const DEFAULT_LABELS: Required<QRScannerLabels> = {
  startCamera: 'Start camera',
  stopCamera: 'Stop camera',
  upload: 'Upload QR image',
  idle: 'Camera is off',
  starting: 'Starting camera…',
  scanning: 'Point the camera at a QR code',
};

function cameraError(e: unknown): QRScanError {
  const name = (e as { name?: string } | null)?.name ?? '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return new QRScanError('CAMERA_DENIED', 'Camera permission was denied. Allow camera access in the browser and try again.');
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new QRScanError('CAMERA_UNAVAILABLE', 'No camera was found on this device.');
  return new QRScanError('CAMERA_UNAVAILABLE', 'The camera could not be started. Camera access needs HTTPS (or localhost).');
}

/**
 * Scans a QR code with the camera or from an uploaded image, entirely in the browser (nothing is uploaded anywhere).
 * Browser only: in Next.js, import it from a client component (`'use client'`).
 */
export function QRScanner(props: QRScannerProps) {
  const { onScan, onError, mode = 'both', facingMode = 'environment', autoStart = true, continuous = false, scansPerSecond = 10, className, style, labels } = props;
  const t = { ...DEFAULT_LABELS, ...labels };
  const useCamera = mode !== 'upload';
  const useUpload = mode !== 'camera';

  const [status, setStatus] = useState<Status>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useRef(0); // bumped on every start/stop so a late async step knows it was cancelled

  // Keep the latest callbacks without restarting the camera when the parent re-renders.
  const handlers = useRef({ onScan, onError, continuous });
  handlers.current = { onScan, onError, continuous };

  const fail = useCallback((error: QRScanError) => {
    setMessage(error.message);
    handlers.current.onError?.(error);
  }, []);

  const stop = useCallback(() => {
    run.current++;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setStatus('idle');
  }, []);

  const start = useCallback(async () => {
    const id = ++run.current;
    setMessage(null);
    setStatus('starting');
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) throw new QRScanError('CAMERA_UNAVAILABLE', 'This browser cannot use the camera. Camera access needs HTTPS (or localhost).');
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facingMode } }, audio: false });
      if (id !== run.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const el = video.current;
      if (!el) return;
      el.srcObject = media;
      el.setAttribute('playsinline', 'true');
      await el.play();
      if (id !== run.current) return;
      setStatus('scanning');

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const delay = 1000 / Math.max(1, scansPerSecond);
      const tick = () => {
        if (id !== run.current) return;
        if (ctx && el.videoWidth > 0) {
          const scale = Math.min(1, 800 / Math.max(el.videoWidth, el.videoHeight));
          canvas.width = Math.round(el.videoWidth * scale);
          canvas.height = Math.round(el.videoHeight * scale);
          ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
          const found = scanImageData(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
          if (found) {
            const keepGoing = handlers.current.continuous;
            if (!keepGoing) stop();
            handlers.current.onScan(found);
            if (!keepGoing) return;
          }
        }
        timer.current = setTimeout(tick, delay);
      };
      tick();
    } catch (e) {
      if (id !== run.current) return;
      stop();
      fail(e instanceof QRScanError ? e : cameraError(e));
    }
  }, [facingMode, scansPerSecond, stop, fail]);

  useEffect(() => {
    if (useCamera && autoStart) void start();
    return () => {
      run.current++;
      if (timer.current) clearTimeout(timer.current);
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
    // Restart only when the camera options change, not on every render.
  }, [useCamera, autoStart, start]);

  const onFile = async (e: { currentTarget: HTMLInputElement }) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // lets the same file be chosen again
    if (!file) return;
    setMessage(null);
    try {
      handlers.current.onScan(await scanQRFromFile(file));
    } catch (err) {
      fail(err instanceof QRScanError ? err : new QRScanError('SCAN_INVALID_IMAGE', 'The image could not be read.'));
    }
  };

  const button: CSSProperties = { padding: '8px 14px', borderRadius: 8, border: '1px solid #c7c7d1', background: '#fff', cursor: 'pointer', font: 'inherit' };
  return (
    <div className={className} style={{ display: 'grid', gap: 10, maxWidth: 420, ...style }}>
      {useCamera && (
        <div style={{ position: 'relative', background: '#111', borderRadius: 12, overflow: 'hidden', aspectRatio: '1 / 1' }}>
          <video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: status === 'scanning' ? 'block' : 'none' }} aria-label="Camera preview" />
          {status !== 'scanning' && (
            <div role="status" style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff', textAlign: 'center', padding: 16 }}>
              {status === 'starting' ? t.starting : t.idle}
            </div>
          )}
          {status === 'scanning' && <div role="status" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, background: 'rgba(0,0,0,.55)', color: '#fff', textAlign: 'center', fontSize: 14 }}>{t.scanning}</div>}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {useCamera && (
          <button type="button" style={button} onClick={() => (status === 'idle' ? void start() : stop())}>
            {status === 'idle' ? t.startCamera : t.stopCamera}
          </button>
        )}
        {useUpload && (
          <label style={{ ...button, display: 'inline-block' }}>
            {t.upload}
            <input type="file" accept="image/*" onChange={onFile} style={{ display: 'none' }} />
          </label>
        )}
      </div>
      {message && (
        <div role="alert" style={{ color: '#b00020', fontSize: 14 }}>
          {message}
        </div>
      )}
    </div>
  );
}
