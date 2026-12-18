import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createApiRouter } from './src/lib/server/apiRouter.ts';

// Load .env.local first (if present locally), then .env
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const PORT = Number(process.env.PORT ?? 3000);
const isProd = process.env.NODE_ENV === 'production';

function allowedOrigins(): Set<string> {
  const list = new Set<string>([
    'http://localhost:3000',
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  for (const val of [process.env.APP_URL, process.env.NEXT_PUBLIC_SITE_URL, process.env.CAP_SERVER_URL]) {
    if (val) {
      try {
        list.add(new URL(val).origin);
      } catch {
        /* ignore malformed URL */
      }
    }
  }
  return list;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers & Capacitor/Web origin handling
  const origins = allowedOrigins();
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

    const origin = req.header('origin');
    if (origin && origins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Service worker headers
  app.get('/sw.js', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Service-Worker-Allowed', '/');
    next();
  });

  // Google OAuth callback bridge (handles both popup in iframe and full-page redirect).
  const oauthCallbackHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Signing in to Freshikart...</title>
    <style>
      body { margin: 0; font-family: Arial, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #ffffff; color: #0F6A3C; text-align: center; padding: 24px; }
      .box { max-width: 340px; }
      h1 { font-size: 20px; margin: 0 0 8px; }
      p { font-size: 14px; color: #365947; margin: 0; }
      a { display: inline-block; margin-top: 16px; color: #0F6A3C; font-weight: 700; }
    </style>
  </head>
  <body>
    <div class="box">
      <h1 id="title">Completing sign-in…</h1>
      <p id="msg">Please wait a moment.</p>
      <a id="home" href="/" style="display:none;">Back to Freshikart</a>
    </div>
    <script>
      (async function () {
        var title = document.getElementById('title');
        var msg = document.getElementById('msg');
        var home = document.getElementById('home');
        function showError(text) {
          title.textContent = 'Sign-in failed';
          msg.textContent = text;
          home.style.display = 'inline-block';
          try {
            if (window.opener && !window.opener.closed) {
              window.opener.postMessage({ type: 'OAUTH_AUTH_ERROR', error: text }, window.location.origin);
            }
          } catch (e) {}
        }
        try {
          var hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
          var query = new URLSearchParams(window.location.search);
          var err = hash.get('error_description') || query.get('error_description') || hash.get('error') || query.get('error');
          var token = hash.get('access_token');
          try { history.replaceState(null, '', '/auth/callback'); } catch (e) {}
          if (err) {
            showError(err);
            return;
          }
          if (!token) {
            showError('Missing Google authentication token. Please try again.');
            return;
          }
          var res = await fetch('/api/auth/google', {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
            body: JSON.stringify({ access_token: token })
          });
          var data = await res.json().catch(function () { return {}; });
          if (!res.ok) {
            showError(data.error || 'Could not complete Google sign-in.');
            return;
          }
          if (window.opener && !window.opener.closed) {
            window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, window.location.origin);
            window.close();
            setTimeout(function () { window.location.replace('/'); }, 500);
          } else {
            window.location.replace('/');
          }
        } catch (e) {
          showError('Network error while completing sign-in.');
        }
      })();
    </script>
  </body>
</html>`;

  const serveOAuthCallback = (_req: express.Request, res: express.Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send(oauthCallbackHtml);
  };
  app.get('/auth/callback', serveOAuthCallback);
  app.get('/auth/callback/', serveOAuthCallback);

  // API routes
  app.use('/api', createApiRouter());

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output missing.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Freshikart server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
