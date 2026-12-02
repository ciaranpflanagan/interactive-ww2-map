import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The on-demand MapLibre chunk (~1.07 MB raw) is expected to exceed 500 kB, so the limit sits just above it.
// The initial bundle is far below this; a regression there would still warn.
export default defineConfig({ plugins: [react()], build: { chunkSizeWarningLimit: 1200 } });
