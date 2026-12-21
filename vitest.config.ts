import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'three-core': fileURLToPath(
        new URL('./node_modules/three/build/three.module.js', import.meta.url),
      ),
    },
  },
  esbuild: { jsx: 'automatic' },
  test: {
    include: ['tests/**/*.test.{ts,mjs,js}', 'evals/**/EVAL.ts'],
    environment: 'node',
    globals: false,
    reporters: ['default'],
  },
});
