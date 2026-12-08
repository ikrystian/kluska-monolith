import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';
import { readFileSync } from 'node:fs';

/**
 * Pin a handful of heavy libraries to dedicated chunks so they:
 *  - load in parallel with the app code instead of inflating one big bundle,
 *  - stay cached across app deploys (their hash only changes on upgrade),
 *  - are only fetched by the routes that need them — maps, charts, the barcode
 *    scanner and image cropper all sit behind lazy boundaries now.
 *
 * Everything else returns `undefined`: Rollup's default splitting then keeps
 * per-route dependencies inside that route's chunk and hoists genuinely shared
 * modules (e.g. individual lucide icons) into automatic shared chunks, instead
 * of one catch-all `vendor` bundle that the entry would have to load eagerly.
 */
function vendorChunk(id: string): string | undefined {
  if (!id.includes('node_modules')) return undefined;

  // Always needed at startup — large and rarely changes, so a stable long-lived
  // cache entry is a clear win.
  if (/[\\/]node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/.test(id)) {
    return 'vendor-react';
  }
  // Tiny styling / state helpers shared by the app shell AND by recharts/radix.
  // Pin them here so Rollup can't fold them into a lazy vendor chunk (e.g.
  // vendor-charts) and then have to pull that whole chunk into the entry.
  if (
    /[\\/]node_modules[\\/](clsx|class-variance-authority|tailwind-merge|tailwindcss-animate|use-sync-external-store|dequal|react-is|swr|next-themes|tslib)[\\/]/.test(
      id,
    )
  ) {
    return 'vendor-utils';
  }
  // Used by the layout shell (page transitions) and most screens.
  if (id.includes('framer-motion') || id.includes('motion-dom') || id.includes('motion-utils')) {
    return 'vendor-motion';
  }
  // Radix primitives back nearly every screen's UI.
  if (id.includes('@radix-ui')) {
    return 'vendor-radix';
  }
  // Widely used for date formatting across calendar/history/running/nutrition.
  if (id.includes('date-fns')) {
    return 'vendor-date';
  }

  // --- lazy-only: never in the initial payload ---

  // recharts — shared by Progress, Measurements and the exercise progress dialog.
  if (id.includes('recharts') || id.includes('/d3-') || id.includes('victory-vendor') || id.includes('internmap')) {
    return 'vendor-charts';
  }
  // leaflet — only the running route maps (RouteMap, LiveRouteMap).
  if (id.includes('leaflet') || id.includes('polyline-encoded')) {
    return 'vendor-maps';
  }
  // mapbox-gl — the gym map; large (~1.5 MB), so it never ships with the entry.
  if (id.includes('mapbox-gl') || id.includes('react-map-gl')) {
    return 'vendor-mapbox';
  }
  // html5-qrcode — only the barcode scanner.
  if (id.includes('html5-qrcode')) {
    return 'vendor-scanner';
  }
  // form stack — every create/edit form, but never the initial dashboard.
  if (id.includes('react-hook-form') || id.includes('@hookform') || id.includes('/zod/')) {
    return 'vendor-forms';
  }

  return undefined;
}

/**
 * Rolldown groups built from `vendorChunk`. A group also takes the dependencies
 * of the modules it captures, so with one flat `manualChunks` function the
 * charts chunk swallowed React itself (recharts imports it) and the entry then
 * had to load all of recharts at startup. Priorities settle it: the startup
 * chunks claim their modules first, and the lazy ones only get what is left.
 */
const STARTUP_CHUNKS = ['vendor-react', 'vendor-utils', 'vendor-motion', 'vendor-radix', 'vendor-date'];
const LAZY_CHUNKS = ['vendor-charts', 'vendor-maps', 'vendor-mapbox', 'vendor-scanner', 'vendor-forms'];

const vendorGroups = [
  ...STARTUP_CHUNKS.map((name) => ({ name, priority: 20, test: (id: string) => vendorChunk(id) === name })),
  ...LAZY_CHUNKS.map((name) => ({ name, priority: 10, test: (id: string) => vendorChunk(id) === name })),
];

export default defineConfig(({ mode }) => {
  // Open Graph needs absolute URLs; index.html reads this via %VITE_SITE_URL%.
  const env = loadEnv(mode, __dirname, '');
  process.env.VITE_SITE_URL = (env.VITE_SITE_URL || 'https://spa.sandbox-ai.pl').replace(/\/$/, '');

  return {
    plugins: [react(), tailwindcss()],
    define: {
      // The build's own version (package.json), shown in the menu and compared with an announcement's required version.
      __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')).version),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          codeSplitting: { groups: vendorGroups },
        },
      },
    },
    server: {
      port: Number(process.env.PORT) || 5173,
      host: true,
    },
    preview: {
      port: Number(process.env.PORT) || 5173,
      host: true,
    },
  };
});
