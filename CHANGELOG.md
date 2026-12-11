# Changelog

## 1.0.0

First release.

- `QRScanner` for the web (React, Next.js): camera and image upload.
- `QRScanner` for React Native / Expo (`qr-scanner-studio/native`): camera and gallery, using a native module bundled in the package (Android CameraX + ZXing, iOS AVFoundation + Core Image). No `expo-camera` or `expo-image-picker` needed.
- `scanQRFromFile`, `scanQRFromUrl`, `scanQRFromSource` and `scanImageData` for scanning without UI.
- `parseQRData(text)` turns scanned text into a typed object: wifi, url, email, phone, sms, whatsapp, vcard, mecard, location, upi, calendar, encrypted, json, text.
- `QRScanError` with codes `SCAN_NOT_FOUND`, `SCAN_INVALID_IMAGE`, `CAMERA_DENIED`, `CAMERA_UNAVAILABLE`, `SCANNER_UNAVAILABLE`.
- One runtime dependency: `jsqr`. Optional peers: `react`, `react-native`.
