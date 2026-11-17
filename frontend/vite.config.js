/**
 * Vite build, dev-server and Vitest configuration for the front end.
 *
 * In development the dev server forwards every /api request to the FastAPI back end, so the
 * browser talks to one origin and the Axios client can use relative URLs.
 */
import { fileURLToPath, URL } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => {
  // Read VITE_* values from .env files so the proxy target can be changed without code edits.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000';

  return {
    plugins: [react(), tailwindcss()],
    // "@/" points at src/ so shadcn components and app code share one import style.
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      // The Plotly basic bundle is about 1.1 MB by itself, so the default 500 kB warning would always
      // fire for it. It is isolated in its own chunk below; the limit is raised just above its size.
      chunkSizeWarningLimit: 1300,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              // One named chunk for Plotly so it is cached on its own and only fetched by chart routes.
              { name: 'plotly', test: /node_modules[/\\](plotly\.js-basic-dist-min|react-plotly\.js)[/\\]/, priority: 20, includeDependenciesRecursively: false },
            ],
          },
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.js'],
      css: false,
    },
  };
});
