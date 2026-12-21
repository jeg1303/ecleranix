import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Split heavy vendor groups so the entry chunk stays small and each lazy
// route fetches only what it needs. This directly improves LCP: the login /
// first screen no longer waits on the chart stack (recharts + d3 + lodash)
// used only by admin analytics pages.
function manualChunks(rawId) {
  const id = rawId.split('\\').join('/');
  if (!id.includes('/node_modules/')) return undefined;

  // Chart stack — pulled in only by pages that render graphs.
  if (
    /\/node_modules\/(recharts|victory-vendor|react-smooth|react-resize-detector)/.test(id) ||
    /\/node_modules\/(d3-[a-z-]+|lodash(?:\/|$)|lodash\.[a-z-]+)/.test(id)
  ) {
    return 'charts';
  }
  // React core + router — needed by every route; keep as one stable chunk so
  // repeat navigations reuse it from the HTTP cache.
  if (/\/node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|@remix-run|cookie)/.test(id)) {
    return 'framework';
  }
  return undefined; // everything else follows the module graph (per-route chunks)
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks,
      },
    },
  },
});
