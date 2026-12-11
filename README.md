<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/hero.png" alt="qr-scanner-studio: scan QR codes from the camera or an uploaded image" width="100%" />
</p>

# qr-scanner-studio

[![npm](https://img.shields.io/npm/v/qr-scanner-studio.svg)](https://www.npmjs.com/package/qr-scanner-studio)
[![downloads](https://img.shields.io/npm/dm/qr-scanner-studio.svg)](https://www.npmjs.com/package/qr-scanner-studio)
[![license](https://img.shields.io/npm/l/qr-scanner-studio.svg)](LICENSE)
![platforms](https://img.shields.io/badge/platforms-Web%20%7C%20Next.js%20%7C%20iOS%20%7C%20Android-blue)
![dependencies](https://img.shields.io/badge/dependencies-1-brightgreen)
![typescript](https://img.shields.io/badge/TypeScript-ready-3178C6)

**Scan QR codes in React, Next.js and React Native.** Use the camera or let the user upload a QR image, and get back the text inside plus a typed object (Wi-Fi, vCard, UPI, URL, calendar and more).

```tsx
import { QRScanner } from 'qr-scanner-studio';

<QRScanner onScan={(r) => console.log(r.text, r.parsed)} />
```

<p align="center">
  <img src="https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/demo.gif" alt="Demo: start the camera, point it at a Wi-Fi QR code, and onScan returns the text and a parsed object" width="560" />
</p>

Scanning runs on the device. Nothing is uploaded. This package only **reads** QR codes. To create them, use the companion package [`qr-gen-studio`](https://www.npmjs.com/package/qr-gen-studio).

## Contents

[Install](#install) · [Version support](#version-support) · [Web (React, Next.js)](#web-react-nextjs) · [React Native / Expo](#react-native--expo) · [What you get back](#what-you-get-back) · [Errors](#errors) · [Troubleshooting](#troubleshooting) · [API reference](#api-reference) · [License](#license)

![Same API on React, Next.js and React Native](https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/platforms.png)

## Install

```bash
npm install qr-scanner-studio
```

React Native (bare or Expo with a development build), for the camera and gallery. Nothing else to install:

```bash
npm install qr-scanner-studio
```

## Version support

| Tool / Platform | Minimum | Maximum (developed against) |
| --- | --- | --- |
| Node.js (build tools, tests) | 18 | 24 |
| React | 18.0.0 | 19.x |
| React Native | 0.72.0 | 0.88.1 |
| Android (React Native) | API 21 (Android 5) | API 34 |
| iOS (React Native) | 13.4 (picking a gallery image needs 14) | latest |
| TypeScript (optional) | 5.0 | 5.9 |
| Browsers | any with ES2020. The camera needs `getUserMedia` and HTTPS or localhost. | latest |

`QRScanner` reads a QR code from the **camera** or from an **uploaded image** and calls `onScan` with the text inside and a parsed object. Reading happens on the device. Nothing is uploaded.

## Web (React, Next.js)

![QRScanner with the camera and the upload button, and the result it returns](https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/scanner.png)

```tsx
'use client'; // Next.js: the scanner needs the browser
import { QRScanner } from 'qr-scanner-studio';

export default function Scan() {
  return (
    <QRScanner
      onScan={(result) => {
        console.log(result.text);   // the exact text in the QR code
        console.log(result.parsed); // { type: 'wifi', data: { ssid, password, security }, raw }
      }}
      onError={(error) => console.log(error.code, error.message)}
    />
  );
}
```

Props: `onScan`, `onError`, `mode` (`'both'` default, `'camera'` or `'upload'`), `facingMode` (`'environment'` default or `'user'`), `autoStart` (default `true`), `continuous` (keep scanning after a hit, default `false`), `scansPerSecond` (default 10), `labels` (change or translate the texts), `className`, `style`.

- The browser asks for camera permission when the camera opens. Browsers only allow the camera on **HTTPS or localhost**.
- After a code is read the camera stops, unless `continuous` is set. The camera is also released when the component unmounts.
- Use `mode="upload"` if you only want the image picker, and `mode="camera"` for the camera only.

![Uploading a QR image and the result](https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/upload.png)

**No UI? Use the functions:**

```ts
import { scanQRFromFile, scanQRFromUrl } from 'qr-scanner-studio';

const result = await scanQRFromFile(inputElement.files![0]); // File or Blob
const fromUrl = await scanQRFromUrl('https://example.com/qr.png'); // needs CORS headers
```

Both reject with a `QRScanError`: `SCAN_NOT_FOUND` (no code in the image), `SCAN_INVALID_IMAGE` (not an image or it could not be loaded), `CAMERA_DENIED`, `CAMERA_UNAVAILABLE`, `SCANNER_UNAVAILABLE`. Inverted (light on dark) codes are read too, and large photos are scaled down automatically.

## React Native / Expo

```bash
npm install qr-scanner-studio
# bare React Native, iOS only:
cd ios && pod install
```

No `expo-camera`, `expo-image-picker` or other camera library is needed. The package ships its own native module and links itself automatically.

```tsx
import { QRScanner } from 'qr-scanner-studio/native';

export default function Scan() {
  return <QRScanner onScan={(r) => console.log(r.text, r.parsed)} onError={(e) => console.log(e.code)} />;
}
```

The camera uses CameraX on Android and AVFoundation on iOS. QR codes are decoded natively (ZXing on Android, Core Image on iOS), and gallery images are chosen with the system picker, so no storage or photo-library permission is needed. Android adds the camera permission by itself. On iOS add a camera text to `Info.plist` (or `app.json` for Expo):

```xml
<key>NSCameraUsageDescription</key>
<string>The camera is used to scan QR codes.</string>
```

Expo apps need a development build (`npx expo prebuild` then `npx expo run:android` or `run:ios`) because the module is native code; **Expo Go cannot load it** and `onError` receives `SCANNER_UNAVAILABLE`. Props: `onScan`, `onError`, `mode`, `facing` (`'back'` default), `autoStart`, `continuous`, `labels`, `style`.

## What you get back

![Six scanned QR codes and the typed objects they return](https://cdn.jsdelivr.net/npm/qr-scanner-studio@1/docs/images/parsed.png)

```ts
interface QRScanResult {
  text: string;        // exactly what is inside the QR code
  bytes: Uint8Array;   // raw payload bytes (binary codes)
  parsed: { type: ParsedQRType; data: unknown; raw: string };
  location?: { topLeft; topRight; bottomLeft; bottomRight }; // web only, in pixels
}
```

`parseQRData(text)` is also exported from every entry, so you can parse any string yourself. It never throws:

| `parsed.type` | `parsed.data` |
| --- | --- |
| `wifi` | `{ ssid, password?, security, hidden? }` |
| `url` | the URL string |
| `email` | `{ address, cc?, bcc?, subject?, body? }` |
| `phone` | `{ number }` |
| `sms` | `{ number, message? }` |
| `whatsapp` | `{ number, message? }` |
| `vcard` | `{ fullName, firstName, lastName, organization, title, phone, email, website, address, note }` (only the ones present) |
| `mecard` | `{ name, phone, email, url, address, note, nickname, birthday }` |
| `location` | `{ latitude, longitude, label? }` (from `geo:` and Google Maps links) |
| `upi` | `{ upiId, name, amount?, currency?, note?, merchantCode?, transactionRef? }` |
| `calendar` | `{ title, start, end, location, description, timezone? }` |
| `encrypted` | `{ payload }`. Decrypt it with `decryptQRPayload` from [`qr-gen-studio`](https://www.npmjs.com/package/qr-gen-studio) and your key. |
| `json` | the parsed JSON value |
| `text` | the text |

```ts
import { decryptQRPayload } from 'qr-gen-studio';
const { parsed } = result;
if (parsed.type === 'encrypted') console.log(await decryptQRPayload(result.text, process.env.QR_SECRET!));
```

> **Treat scanned data as untrusted.** Anyone can print a QR code. Check a URL before opening it, and never act on a payment (`upi`) or Wi-Fi code without showing it to the user first.

## Errors

Every failure is a `QRScanError`. Check `error.code` (stable) rather than the message.

| Code | Meaning |
| --- | --- |
| `SCAN_NOT_FOUND` | no QR code in the image |
| `SCAN_INVALID_IMAGE` | the file is not an image, or it could not be loaded |
| `CAMERA_DENIED` | the user refused camera permission |
| `CAMERA_UNAVAILABLE` | no camera, or the page is not on HTTPS / localhost |
| `SCANNER_UNAVAILABLE` | the browser cannot read image pixels (no 2D canvas) |

## Troubleshooting

- **Camera does not open**: browsers allow the camera only on HTTPS or `localhost`, and the user must accept the permission prompt. A blocked permission has to be re-enabled in the browser settings (`CAMERA_DENIED`).
- **`SCAN_NOT_FOUND` for an image that has a code**: use a sharper or larger picture, crop closer to the code, and avoid glare. Very small or blurry codes cannot be read.
- **Next.js: `document is not defined`**: use the scanner only in a client component (`'use client'`).
- **React Native: `SCANNER_UNAVAILABLE`**: the native module is not in the app build. Rebuild the app after installing (`pod install` on iOS, a clean Gradle build on Android, or `npx expo prebuild`). It does not run in Expo Go.
- **React Native iOS: crash when the camera opens**: add `NSCameraUsageDescription` to `Info.plist`.

> **What is not tested:** the automated tests use stand-ins for the camera, canvas, `react-native` and this package's native module, and decode real generated QR codes with the same decoder the package uses. There are no automated tests on a real browser camera, Android or iOS device, and the Android (Kotlin) and iOS (Objective-C) native code has not been compiled or run on a device yet. If you find a device-specific problem, please report it.

## API reference

| Export | Description |
| --- | --- |
| `QRScanner` | camera and image-upload component. Web from `qr-scanner-studio`, React Native from `qr-scanner-studio/native`. |
| `scanQRFromFile(file)` | read a QR code from a `File` / `Blob` (web). Resolves to `QRScanResult`. |
| `scanQRFromUrl(url)` | read a QR code from an image URL or data URL (web). |
| `scanQRFromSource(source, w, h)` | read from a canvas, image, bitmap or video frame. `QRScanResult` or `null`. |
| `scanImageData(rgba, w, h)` | read from raw RGBA pixels (works in Node). `QRScanResult` or `null`. |
| `parseQRData(text)` | text from a QR code to `{ type, data, raw }`. Never throws. |
| `QRScanError` | the error class |

Entry points: `qr-scanner-studio` (web component and functions, needs a browser for the camera and uploads) and `qr-scanner-studio/native` (React Native component).

## License

MIT. Built on [`jsQR`](https://github.com/cozmo/jsQR) (Apache-2.0). "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.
