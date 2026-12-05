import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { AgentApiError, runBossAgent } from './server/agentService';
import type { AgentChatRequest } from './src/types/agent';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight per-IP sliding window rate limiter for /api/agent (30 req / minute)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 30;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  return false;
}

function validateAgentRequest(body: unknown): { ok: true; data: AgentChatRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid JSON body.' };
  }
  const b = body as Record<string, unknown>;
  const language = b.language === 'pt-BR' ? 'pt-BR' : 'es';
  const todayISO = typeof b.todayISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.todayISO)
    ? b.todayISO
    : new Date().toISOString().slice(0, 10);
  const currentTimeHHMM =
    typeof b.currentTimeHHMM === 'string' && /^\d{2}:\d{2}$/.test(b.currentTimeHHMM)
      ? b.currentTimeHHMM
      : '12:00';

  if (!Array.isArray(b.messages) || b.messages.length === 0 || b.messages.length > 30) {
    return { ok: false, error: 'messages must be a non-empty array (max 30).' };
  }

  const sanitizedMessages = b.messages.map((item) => {
    if (!item || typeof item !== 'object') return null;
    const msg = item as Record<string, unknown>;
    const role = msg.role === 'assistant' ? 'assistant' : msg.role === 'user' ? 'user' : null;
    const content = typeof msg.content === 'string' ? msg.content.trim().slice(0, 2000) : '';
    if (!role || !content) return null;
    return { role, content } as const;
  });

  if (sanitizedMessages.some((m) => m === null)) {
    return { ok: false, error: 'Each message must include a valid role and non-empty content.' };
  }

  if (!b.snapshot || typeof b.snapshot !== 'object') {
    return { ok: false, error: 'Business snapshot is required.' };
  }
  const snap = b.snapshot as Record<string, unknown>;
  if (typeof snap.name !== 'string' || !Array.isArray(snap.services) || !Array.isArray(snap.appointments)) {
    return { ok: false, error: 'Snapshot must contain business name, services, and appointments.' };
  }

  return {
    ok: true,
    data: {
      language,
      todayISO,
      currentTimeHHMM,
      messages: sanitizedMessages.filter((m): m is NonNullable<typeof m> => m !== null),
      snapshot: b.snapshot as AgentChatRequest['snapshot'],
    },
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/agent', async (req, res) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Demasiadas consultas seguidas. Espera un momento e intenta de nuevo.',
        code: 'RATE_LIMITED',
      });
      return;
    }

    const parsed = validateAgentRequest(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error, code: 'BAD_REQUEST' });
      return;
    }

    try {
      const result = await runBossAgent(parsed.data);
      res.json(result);
    } catch (err: unknown) {
      if (err instanceof AgentApiError) {
        res.status(err.statusCode).json({ error: err.message, code: err.code });
        return;
      }
      res.status(500).json({
        error: 'Error inesperado al procesar la solicitud del agente.',
        code: 'INTERNAL_ERROR',
      });
    }
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Turno server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
