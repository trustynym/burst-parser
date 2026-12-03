import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import dts from 'vite-plugin-dts';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, './index.ts'),
      name: 'BurstParser',
      fileName: 'index',
    },
    sourcemap: true,
    rollupOptions: {
      external: [
      ],
    },
  },
  plugins: [dts({
    insertTypesEntry: true,
  })]
})
