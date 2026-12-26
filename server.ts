import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { dictionaryHub } from './src/server/dictionaries.ts';
import { gameEngine } from './src/server/gameEngine.ts';
import type { BotDifficulty } from './src/shared/types.ts';
import type { Language, RoomRules, Visibility } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  // APP_URL: public base URL of this app (e.g. https://bombparty.example.com).
  // Mirrors the nebula-p pattern: when set, it is the base for any
  // server/client-generated public link and enables a Host-header guard.
  function normalizeAppUrl(raw?: string): string | null {
    if (!raw || !raw.trim()) return null;
    try {
      const u = new URL(raw.trim());
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return u.origin; // scheme://host[:port], no trailing slash or path
    } catch {
      return null;
    }
  }
  const APP_URL = normalizeAppUrl(process.env.APP_URL);

  // Host-header guard (opt-in): when HOST_HEADER_GUARD=1 and APP_URL is set,
  // reject requests whose Host does not match APP_URL. Prevents DNS-rebinding /
  // host-injection. Disabled by default so a misconfigured APP_URL can never
  // silently lock the app out. Loopback is always allowed. Mirrors the
  // hardening available in nebula-p, but made explicit to avoid footguns.
  const ENABLE_HOST_GUARD =
    process.env.HOST_HEADER_GUARD === '1' ||
    process.env.HOST_HEADER_GUARD === 'true';
  if (APP_URL && ENABLE_HOST_GUARD) {
    const allowedHost = new URL(APP_URL).host;
    app.use((req, res, next) => {
      const host = req.headers.host;
      if (!host) return next();
      const lower = host.toLowerCase();
      const isLoopback =
        lower === 'localhost' ||
        lower.startsWith('localhost:') ||
        lower.startsWith('127.0.0.1') ||
        lower.startsWith('[::1]');
      if (lower === allowedHost || isLoopback) return next();
      res.status(400).json({ ok: false, error: 'Invalid Host header' });
    });
  }

  // REST API for public room discovery and room creation
  app.get('/api/config', (_req, res) => {
    res.json({ appUrl: APP_URL });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      dictionaries: dictionaryHub.getStats(),
      dictionaryDetails: dictionaryHub.getDetailedStats(),
    });
  });

  app.get('/api/dictionary/check', (req, res) => {
    const rawLang = String(req.query.lang || 'en').toLowerCase();
    const lang: Language = rawLang === 'fr' || rawLang === 'es' ? rawLang : 'en';
    const q = String(req.query.q || '').slice(0, 32);
    const limitRaw = Number(req.query.limit || 24);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(48, limitRaw)) : 24;
    const bannedRaw = String(req.query.banned || '');
    const banned = bannedRaw
      ? bannedRaw
          .split(',')
          .map((c) => c.trim().toUpperCase())
          .filter((c) => /^[A-Z]$/.test(c))
          .slice(0, 4)
      : undefined;
    res.json(dictionaryHub.searchWords(lang, q, limit, banned));
  });

  app.get('/api/dictionary/prompt', (req, res) => {
    const rawLang = String(req.query.lang || 'en').toLowerCase();
    const lang: Language = rawLang === 'fr' || rawLang === 'es' ? rawLang : 'en';
    const rawDiff = String(req.query.diff || 'easy').toLowerCase();
    const diff = rawDiff === 'medium' || rawDiff === 'hard' ? rawDiff : 'easy';
    const prev = req.query.prev ? String(req.query.prev).toUpperCase() : undefined;
    const bannedRaw = String(req.query.banned || '');
    const banned = bannedRaw
      ? bannedRaw
          .split(',')
          .map((c) => c.trim().toUpperCase())
          .filter((c) => /^[A-Z]$/.test(c))
          .slice(0, 4)
      : undefined;
    const prompt = dictionaryHub.pickPrompt(lang, diff, prev, banned);
    const wordCount = dictionaryHub.countMatchingWords(lang, prompt, banned);
    const sampleWords = dictionaryHub.findSampleWords(lang, prompt, 3, new Set(), banned);
    res.json({ language: lang, difficulty: diff, prompt, wordCount, sampleWords });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      rooms: gameEngine.getPublicRooms(),
      stats: gameEngine.getLobbyStats(),
    });
  });

  app.get('/api/rooms/:code/exists', (req, res) => {
    const code = String(req.params.code || '').toUpperCase();
    res.json({ exists: gameEngine.roomExists(code), code });
  });

  app.post('/api/rooms', (req, res) => {
    const body = (req.body ?? {}) as {
      name?: string;
      language?: Language;
      visibility?: Visibility;
      rules?: Partial<RoomRules>;
      bots?: number;
      botDifficulty?: BotDifficulty;
      code?: string;
    };
    const result = gameEngine.createRoom(body);
    res.status(201).json(result);
  });

  const server = http.createServer(app);

  // WebSocket server mounted on /ws on the same port 3000 HTTP server via manual upgrade
  // so other WebSocket paths (e.g. Vite dev transport) are not destroyed.
  const wss = new WebSocketServer({ noServer: true });
  wss.on('connection', (ws) => {
    gameEngine.handleConnection(ws);
  });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (url.pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`BombParty Live server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
