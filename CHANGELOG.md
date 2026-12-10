# Changelog

## 1.0.0

First release.

- `QRScanner` for the web (React, Next.js): camera and image upload.
- `QRScanner` for React Native / Expo (`@akvasanthakumar/qr-code-scanner/native`): camera (`expo-camera`) and gallery (`expo-image-picker`).
- `scanQRFromFile`, `scanQRFromUrl`, `scanQRFromSource` and `scanImageData` for scanning without UI.
- `parseQRData(text)` turns scanned text into a typed object: wifi, url, email, phone, sms, whatsapp, vcard, mecard, location, upi, calendar, encrypted, json, text.
- `QRScanError` with codes `SCAN_NOT_FOUND`, `SCAN_INVALID_IMAGE`, `CAMERA_DENIED`, `CAMERA_UNAVAILABLE`, `SCANNER_UNAVAILABLE`.
- One runtime dependency: `jsqr`. Optional peers: `expo-camera`, `expo-image-picker`.
