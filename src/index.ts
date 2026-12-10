export { QRScanner, type QRScannerProps, type QRScannerLabels } from './components/web/QRScanner';
export { scanQRFromFile, scanQRFromUrl, scanQRFromSource } from './web';
export { scanImageData, type QRScanResult } from './decode';
export { parseQRData, type ParsedQR, type ParsedQRType } from './parse';
export { QRScanError, type QRScanErrorCode } from './errors';
