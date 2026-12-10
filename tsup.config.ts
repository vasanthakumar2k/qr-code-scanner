import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', native: 'src/native.ts' },
  format: ['esm', 'cjs'],
  dts: true,
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: 'es2020',
  splitting: true,
  external: ['react', 'react/jsx-runtime', 'react-native', 'jsqr', 'expo-camera', 'expo-image-picker'],
});
