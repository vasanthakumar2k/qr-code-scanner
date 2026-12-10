export type QRScanErrorCode =
  | 'SCAN_NOT_FOUND'
  | 'SCAN_INVALID_IMAGE'
  | 'CAMERA_DENIED'
  | 'CAMERA_UNAVAILABLE'
  | 'SCANNER_UNAVAILABLE';

/** The only error this package throws or reports. Check `code` (stable) rather than the message. */
export class QRScanError extends Error {
  readonly code: QRScanErrorCode;

  constructor(code: QRScanErrorCode, message: string) {
    super(message);
    this.name = 'QRScanError';
    this.code = code;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
