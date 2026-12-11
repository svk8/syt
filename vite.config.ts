import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';
import {validateCalendarProxyUrl} from './src/lib/proxyRules';
import {
  validateProjectAiRequest,
  validateProjectAiSpeakRequest,
} from './src/lib/projectAiRules';
import {
  assembleProjectFromDiscussion,
  chatAboutProject,
  generateProjectProposal,
  refineAssembledProposal,
  synthesizeProjectSpeech,
} from './src/server/projectArchitect';

const MAX_AI_BODY_BYTES = 4 * 1024 * 1024;

function readIncomingJsonBody(req: any, maxBytes: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Слишком большой размер запроса или аудиозаписи к AI-архитектору'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(text));
      } catch {
        reject(Object.assign(new Error('Некорректный JSON в теле запроса'), { statusCode: 400 }));
      }
    });
    req.on('error', (err: Error) => reject(err));
  });
}

function createProjectAiMiddleware() {
  return async (req: any, res: any, next: any) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/api/project-ai')) {
      return next();
    }
    if ((req.method || 'GET').toUpperCase() !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Метод не поддерживается, используйте POST' }));
      return;
    }

    try {
      const rawBody = await readIncomingJsonBody(req, MAX_AI_BODY_BYTES);
      const action =
        rawBody && typeof rawBody === 'object'
          ? (rawBody as Record<string, unknown>).action
          : undefined;

      if (action === 'speak') {
        const speakCheck = validateProjectAiSpeakRequest(rawBody);
        if (!speakCheck.ok) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: speakCheck.error }));
          return;
        }
        const tts = await synthesizeProjectSpeech(speakCheck.data);
        res.statusCode = tts.ok ? 200 : tts.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(
            tts.ok ? { audioBase64: tts.audioBase64, mimeType: tts.mimeType } : { error: tts.error }
          )
        );
        return;
      }

      const validation = validateProjectAiRequest(rawBody);
      if (!validation.ok) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: validation.error }));
        return;
      }

      if (validation.data.action === 'chat') {
        const chatted = await chatAboutProject(validation.data);
        res.statusCode = chatted.ok ? 200 : chatted.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(chatted.ok ? { result: chatted.result } : { error: chatted.error })
        );
        return;
      }

      if (validation.data.action === 'assemble') {
        const assembled = await assembleProjectFromDiscussion(validation.data);
        res.statusCode = assembled.ok ? 200 : assembled.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(assembled.ok ? { proposal: assembled.proposal } : { error: assembled.error })
        );
        return;
      }

      if (validation.data.action === 'refine') {
        const refined = await refineAssembledProposal(validation.data);
        res.statusCode = refined.ok ? 200 : refined.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(refined.ok ? { result: refined.result } : { error: refined.error })
        );
        return;
      }

      const result = await generateProjectProposal(validation.data);
      res.statusCode = result.ok ? 200 : result.status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(
        JSON.stringify(result.ok ? { proposal: result.proposal } : { error: result.error })
      );
    } catch (err: any) {
      const status = typeof err?.statusCode === 'number' ? err.statusCode : 500;
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Ошибка обработки запроса',
        })
      );
    }
  };
}

function createCalendarProxyMiddleware() {
  return async (req: any, res: any, next: any) => {
    const reqUrl = req.url || '';
    if (!reqUrl.startsWith('/api/calendar-proxy')) {
      return next();
    }
    const parsedUrl = new URL(reqUrl, 'http://localhost');
    const targetUrl = parsedUrl.searchParams.get('url');
    if (!targetUrl) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'Параметр url обязателен' }));
      return;
    }

    const check = validateCalendarProxyUrl(targetUrl);
    if (!check.ok) {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: check.error }));
      return;
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const upstream = await fetch(check.url.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'User-Agent': 'SutCalendarSync/1.0',
          Accept: 'text/calendar, text/plain, */*',
        },
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: `Сервер календаря вернул ошибку HTTP ${upstream.status}` }));
        return;
      }

      const body = await upstream.text();
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
      res.end(body);
    } catch (err: unknown) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          error: err instanceof Error ? err.message : 'Не удалось получить данные с сервера календаря',
        })
      );
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'favicon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'Суть — Проекты, неделя и результаты',
          short_name: 'Суть',
          description:
            'Персональная система управления стратегическими проектами, задачами, расписанием недели и личными финансами.',
          theme_color: '#0F2744',
          background_color: '#F6F8FA',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/^\/api\//, /^\/mockups\.html$/],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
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
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      {
        name: 'calendar-proxy',
        configureServer(server) {
          server.middlewares.use(createProjectAiMiddleware());
          server.middlewares.use(createCalendarProxyMiddleware());
        },
        configurePreviewServer(server) {
          server.middlewares.use(createProjectAiMiddleware());
          server.middlewares.use(createCalendarProxyMiddleware());
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      proxy: {
        '/api/yougile': {
          target: 'https://ru.yougile.com/api-v2',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/yougile/, ''),
          secure: true,
        },
        '/api/calendar-google': {
          target: 'https://calendar.google.com',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api\/calendar-google/, ''),
          secure: true,
        },
      },
    },
  };
});
