// Checks the built package the way a consumer sees it: both entries exist (ESM and CJS), the web entry loads in plain
// Node and parses text, the native entry does not leak into the web build, and the published file list is clean.
import { execFileSync } from 'node:child_process';
import fs, { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const require = createRequire(import.meta.url);
let failed = 0;
const check = (ok, message) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${message}`);
  if (!ok) failed++;
};

// 1. every file referenced by "exports" exists
const files = new Set();
const walk = (v) => (typeof v === 'string' ? files.add(v) : v && typeof v === 'object' && Object.values(v).forEach(walk));
walk(pkg.exports);
[pkg.main, pkg.module, pkg.types, pkg['react-native']].forEach((f) => f && files.add(f));
for (const f of files) if (f.startsWith('./dist')) check(existsSync(path.join(root, f)), `exists ${f}`);

// 2. the web entry loads in plain Node (no browser globals are touched at import time) and works
const web = ['QRScanner', 'scanQRFromFile', 'scanQRFromUrl', 'scanQRFromSource', 'scanImageData', 'parseQRData', 'QRScanError'];
const esm = await import(pathToFileURL(path.join(root, 'dist/index.js')).href).catch((e) => ({ error: e }));
const cjs = (() => { try { return require(path.join(root, 'dist/index.cjs')); } catch (e) { return { error: e }; } })();
for (const [kind, mod] of [['esm', esm], ['cjs', cjs]]) {
  const missing = web.filter((n) => typeof mod[n] === 'undefined');
  check(!mod.error && missing.length === 0, `. (${kind}) exports ${web.length} names${missing.length ? ` — missing: ${missing}` : ''}${mod.error ? ` — ${mod.error.message}` : ''}`);
}
for (const [kind, mod] of [['esm', esm], ['cjs', cjs]]) {
  const p = mod.parseQRData?.('WIFI:T:WPA;S:Home;P:password123;;');
  check(p?.type === 'wifi' && p.data.ssid === 'Home', `${kind} parseQRData works`);
}

// 3. the native entry needs react-native, so it is checked as text: it must use the bundled native module, the web entry must not
const read = (f) => readFileSync(path.join(root, 'dist', f), 'utf8');
check(/QRScannerStudioView/.test(read('native.js')) && /QRScannerStudio/.test(read('native.cjs')), 'native entry uses the bundled native module');
const nativeText = fs.readdirSync(path.join(root, 'dist')).filter((n) => /\.(js|cjs)$/.test(n)).map(read).join('');
check(!/expo-camera|expo-image-picker/.test(nativeText), 'no expo-camera / expo-image-picker anywhere in dist');
for (const f of ['android/build.gradle', 'android/src/main/AndroidManifest.xml', 'android/src/main/java/com/qrscannerstudio/QRScannerStudioPackage.kt', 'ios/QRScannerStudio.m', 'ios/QRScannerStudioViewManager.m', 'qr-scanner-studio.podspec']) check(existsSync(path.join(root, f)), `native source exists ${f}`);
const webText = read('index.js') + read('index.cjs');
check(!/from ["']react-native["']|require\(["']react-native["']\)/.test(webText), 'web entry does not import react-native');
check(!/react-dom/.test(readdirSync(path.join(root, 'dist')).filter((f) => /\.(js|cjs)$/.test(f)).map(read).join('')), 'no react-dom dependency');
check(!/qr-gen-studio/.test(webText + read('native.js')), 'does not depend on the generator package');

// 4. what npm would publish
const pack = JSON.parse(execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, shell: true }).toString());
const published = pack[0].files.map((f) => f.path);
check(published.every((f) => /^(dist\/|android\/|ios\/|qr-scanner-studio\.podspec$|docs\/images\/|README\.md$|CHANGELOG\.md$|LICENSE$|package\.json$)/.test(f)), `published files are clean (${published.length} files, ${(pack[0].size / 1024).toFixed(0)} kB)`);
check(!published.some((f) => /^(src|tests|scripts|node_modules)\//.test(f)), 'no src / tests published');

console.log(failed ? `\n${failed} check(s) failed` : '\nAll package checks passed');
process.exit(failed ? 1 : 0);
