import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'http';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

function createApkMiddleware(root: string) {
  const apkRoot = path.resolve(root, 'docs/app-apk');
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = (req.url || '').split('?')[0];
    const marker = '/docs/app-apk/';
    const idx = rawUrl.indexOf(marker);
    if (idx === -1) return next();

    let relPath = '';
    try {
      relPath = decodeURIComponent(rawUrl.slice(idx + marker.length));
    } catch {
      return next();
    }

    const target = path.resolve(apkRoot, relPath);
    if (!target.startsWith(apkRoot + path.sep) || !fs.existsSync(target)) {
      return next();
    }

    const stat = fs.statSync(target);
    if (!stat.isFile()) return next();

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(target)}"`);
    res.setHeader('Content-Length', String(stat.size));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(target).pipe(res);
  };
}

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || '/',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/complaint-management-system-maihar/',
          name: 'Maihar Nagar Palika Seva',
          short_name: 'Maihar Seva',
          description:
            'Citizen and officer municipal services portal for Maihar Nagar Palika, Madhya Pradesh.',
          theme_color: '#2196F3',
          background_color: '#F6F8FB',
          display: 'standalone',
          start_url: '/complaint-management-system-maihar/',
          scope: '/complaint-management-system-maihar/',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          navigateFallbackDenylist: [/\.apk$/i, /\/docs\/app-apk\//i],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const root = import.meta.dirname || process.cwd();
          const distDir = path.resolve(root, 'dist');
          const srcAssets = path.resolve(root, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
      {
        name: 'serve-and-bundle-apks',
        configureServer(server) {
          const root = import.meta.dirname || process.cwd();
          server.middlewares.use(createApkMiddleware(root));
        },
        configurePreviewServer(server) {
          const root = import.meta.dirname || process.cwd();
          server.middlewares.use(createApkMiddleware(root));
        },
        closeBundle(error?: Error): void {
          if (error) return;
          const flavor = (process.env.VITE_APP_FLAVOR || '').toLowerCase();
          if (flavor === 'citizen' || flavor === 'officer') {
            return;
          }
          const root = import.meta.dirname || process.cwd();
          const distDir = path.resolve(root, 'dist');
          const srcApkDir = path.resolve(root, 'docs/app-apk');
          const distApkDir = path.resolve(distDir, 'docs/app-apk');
          if (fs.existsSync(distDir) && fs.existsSync(srcApkDir)) {
            fs.cpSync(srcApkDir, distApkDir, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || process.cwd(), '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
