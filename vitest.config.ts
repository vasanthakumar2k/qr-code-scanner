import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const mock = (f: string) => fileURLToPath(new URL(`./tests/mocks/${f}`, import.meta.url));

export default defineConfig({
  resolve: {
    alias: { 'react-native': mock('react-native.tsx'), 'expo-camera': mock('expo-camera.tsx'), 'expo-image-picker': mock('expo-image-picker.ts') },
  },
  test: { include: ['tests/**/*.test.{ts,tsx}'], environment: 'node', testTimeout: 30000 },
});
