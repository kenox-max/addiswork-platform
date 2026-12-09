import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { detectSuspiciousListing } from './src/lib/validation.ts';
import {
  autoStartTelegramBot,
  callTelegramApi,
  formatJobAlertHtml,
  getActivePublicSiteUrl,
  handleTelegramUpdate,
  isPrivateOrPreviewUrl,
  isPublicMiniAppUrl,
  isTelegramPollingActive,
  sendTelegramMessage,
  setupTelegramBot,
} from './server/telegram-bot.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });
const adminAuth = getAuth(adminApp);

interface AuthRequest extends Request {
  user?: DecodedIdToken;
  rawToken?: string;
}

// Simple sliding-window rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    }
    bucket.count += 1;
    next();
  };
}

async function requireFirebaseAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Authentication token missing' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.rawToken = token;
    next();
  } catch (err) {
    console.error('Token verification failed:', err);
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

async function requireAdminAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user || !req.user.email_verified) {
    return res.status(403).json({ error: 'Verified administrator account required' });
  }
  if (req.user.email === 'lako65582@gmail.com') {
    return next();
  }
  try {
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/admins/${encodeURIComponent(req.user.uid)}`;
    const resp = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${req.rawToken || ''}` },
    });
    if (resp.ok) {
      return next();
    }
  } catch (err) {
    console.error('Admin verification lookup error:', err);
  }
  return res.status(403).json({ error: 'Administrator privileges required' });
}

const aiAssistSchema = z.object({
  action: z.enum(['improve_summary', 'ats_optimize', 'generate_cover_letter', 'tailor_bullets']),
  cvData: z.object({
    personalInfo: z.object({
      fullName: z.string().max(120),
      headline: z.string().max(180).optional().default(''),
      city: z.string().max(80).optional().default('Addis Ababa'),
    }),
    summary: z.string().max(2500).optional().default(''),
    skills: z.array(z.string().max(80)).max(40).optional().default([]),
    experience: z
      .array(
        z.object({
          company: z.string().max(140),
          role: z.string().max(140),
          startDate: z.string().max(40).optional().default(''),
          endDate: z.string().max(40).optional().default(''),
          highlights: z.string().max(2000).optional().default(''),
        }),
      )
      .max(20)
      .optional()
      .default([]),
    education: z
      .array(
        z.object({
          institution: z.string().max(160),
          degree: z.string().max(120),
          field: z.string().max(120),
        }),
      )
      .max(15)
      .optional()
      .default([]),
  }),
  targetJob: z
    .object({
      title: z.string().max(160),
      companyName: z.string().max(140),
      requirements: z.string().max(4000).optional().default(''),
      skills: z.array(z.string().max(80)).max(25).optional().default([]),
    })
    .optional(),
});

const telegramDispatchSchema = z.object({
  chatId: z.string().trim().min(1).max(64),
  text: z.string().trim().min(1).max(3500),
});

const telegramBroadcastSchema = z.object({
  chatIds: z.array(z.string().trim().min(1).max(64)).min(1).max(50),
  job: z.object({
    id: z.string().max(128),
    title: z.string().max(160),
    companyName: z.string().max(140),
    city: z.string().max(80),
    employmentType: z.string().max(60),
    experienceLevel: z.string().max(60),
    category: z.string().max(80),
    salaryMin: z.number().optional(),
    salaryMax: z.number().optional(),
    salaryCurrency: z.string().max(10).default('ETB'),
    deadline: z.string().max(40),
    isFeatured: z.boolean().default(false),
    skills: z.array(z.string().max(60)).max(25).default([]),
  }),
});

const scamCheckSchema = z.object({
  title: z.string().max(160),
  description: z.string().max(6000),
  requirements: z.string().max(4000).optional(),
  externalUrl: z.string().max(300).optional(),
});

function resolvePublicAppUrl(req: Request): string | undefined {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.startsWith('https://')) {
    return configured.replace(/\/+$/, '');
  }
  const proto = req.get('x-forwarded-proto') || req.protocol;
  const host = req.get('host');
  if (proto === 'https' && host && !host.includes('localhost')) {
    return `https://${host}`;
  }
  return undefined;
}

function resolveMiniAppUrl(req: Request): string {
  const miniAppConfigured = process.env.MINI_APP_URL?.trim();
  if (miniAppConfigured && isPublicMiniAppUrl(miniAppConfigured)) {
    return miniAppConfigured.replace(/\/+$/, '');
  }
  const pub = resolvePublicAppUrl(req);
  if (isPublicMiniAppUrl(pub)) {
    return pub!;
  }
  return getActivePublicSiteUrl();
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Health Check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'AddisWork Platform API',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
    });
  });

  // Deterministic Ethiopian Anti-Scam Listing Check
  app.post('/api/security/check-listing', rateLimit(30, 60_000), requireFirebaseAuth, (req, res) => {
    const parsed = scamCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid listing payload', details: parsed.error.flatten() });
    }
    const result = detectSuspiciousListing(parsed.data);
    return res.json(result);
  });

  // Server-Side Gemini AI CV & Cover Letter Optimization
  app.post('/api/ai/cv-assist', rateLimit(15, 60_000), requireFirebaseAuth, async (req: AuthRequest, res) => {
    const parsed = aiAssistSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid CV assistance request', details: parsed.error.flatten() });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.',
      });
    }

    const { action, cvData, targetJob } = parsed.data;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are an Ethiopian career advisor and ATS resume specialist.',
      'STRICT GROUNDING RULE: Never fabricate, invent, or exaggerate any degrees, employers, job titles, dates, metrics, certifications, or skills that are not explicitly present in the user-provided CV JSON.',
      'Only refine phrasing, clarity, structure, and keyword alignment using facts supplied by the candidate.',
      'Keep tone crisp, professional, and tailored to Ethiopian and international employers.',
    ].join(' ');

    const userPrompt = JSON.stringify({
      task: action,
      candidate: cvData,
      targetJob: targetJob || null,
    });

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Perform the requested CV assistance task strictly from these candidate facts:\n${userPrompt}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              resultText: {
                type: Type.STRING,
                description: 'The improved professional summary, tailored bullets, or cover letter text.',
              },
              suggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-5 concrete, honest recommendations based strictly on existing CV content.',
              },
              matchedSkills: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Skills present in the CV relevant to the role.',
              },
              missingKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Keywords from targetJob not yet highlighted (advisory only).',
              },
            },
            required: ['resultText', 'suggestions', 'matchedSkills', 'missingKeywords'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const json = JSON.parse(raw);
      return res.json(json);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI generation failed';
      console.error('Gemini CV Assist Error:', err);
      return res.status(502).json({ error: `AI assistance unavailable: ${message}` });
    }
  });

  // Telegram Bot Status & Diagnostics (Admin Only)
  app.get('/api/telegram/status', rateLimit(30, 60_000), requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const appUrl = resolvePublicAppUrl(req);
    const suggestedWebhookUrl = appUrl ? `${appUrl}/api/telegram/webhook` : null;

    if (!botToken) {
      return res.json({
        configured: false,
        pollingEnabled: process.env.TELEGRAM_BOT_POLLING === 'true',
        pollingActive: false,
        transportMode: 'unconfigured',
        isPreviewHost: isPrivateOrPreviewUrl(appUrl),
        suggestedWebhookUrl,
        bot: null,
        webhook: null,
      });
    }

    try {
      const [me, webhookInfo, menuBtn] = await Promise.all([
        callTelegramApi<{ id: number; username: string; first_name: string }>(botToken, 'getMe'),
        callTelegramApi<{ url: string; pending_update_count: number; last_error_message?: string }>(
          botToken,
          'getWebhookInfo',
        ),
        callTelegramApi<{ type: string; text?: string; web_app?: { url: string } }>(botToken, 'getChatMenuButton'),
      ]);
      const pollingActive = isTelegramPollingActive();
      const activeWebhookUrl = webhookInfo.ok ? webhookInfo.result?.url || '' : '';
      return res.json({
        configured: true,
        pollingEnabled: process.env.TELEGRAM_BOT_POLLING === 'true',
        pollingActive,
        transportMode: pollingActive ? 'polling' : activeWebhookUrl ? 'webhook' : 'idle',
        isPreviewHost: isPrivateOrPreviewUrl(appUrl),
        suggestedWebhookUrl,
        bot: me.ok ? me.result : null,
        botError: !me.ok ? me.description : undefined,
        webhook: webhookInfo.ok ? webhookInfo.result : null,
        menuButton: menuBtn.ok ? menuBtn.result : null,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to inspect Telegram bot';
      return res.status(502).json({ configured: true, error: msg, suggestedWebhookUrl });
    }
  });

  // Telegram Bot Command Menu, Mini App Menu Button & Webhook/Polling Registration (Admin Only)
  app.post('/api/telegram/setup', rateLimit(10, 60_000), requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(503).json({
        error: 'TELEGRAM_BOT_TOKEN is not configured. Create a bot with @BotFather and add TELEGRAM_BOT_TOKEN in Secrets.',
      });
    }

    const rawMode = req.body?.mode;
    const mode: 'auto' | 'webhook' | 'polling' =
      rawMode === 'webhook' || rawMode === 'polling' ? rawMode : 'auto';
    const rawMiniAppUrl = typeof req.body?.miniAppUrl === 'string' ? req.body.miniAppUrl.trim() : '';
    if (rawMiniAppUrl && !isPublicMiniAppUrl(rawMiniAppUrl)) {
      return res.status(400).json({
        error: 'Mini App URL must be a public https:// URL (for example your Render URL, not localhost or ais-dev preview).',
      });
    }
    const appUrl = resolvePublicAppUrl(req);
    const webhookUrl = appUrl ? `${appUrl}/api/telegram/webhook` : undefined;
    const effectiveMiniAppUrl = rawMiniAppUrl || resolveMiniAppUrl(req);
    try {
      const result = await setupTelegramBot(
        botToken,
        webhookUrl,
        process.env.TELEGRAM_WEBHOOK_SECRET,
        mode,
        effectiveMiniAppUrl,
      );
      return res.json({ ...result, webhookUrl: webhookUrl || null, miniAppUrl: effectiveMiniAppUrl || null });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to configure Telegram bot';
      return res.status(502).json({ error: msg });
    }
  });

  // Telegram Job Alert Broadcast to Matching Subscribers (Admin Only)
  app.post('/api/telegram/broadcast', rateLimit(10, 60_000), requireFirebaseAuth, requireAdminAuth, async (req, res) => {
    const parsed = telegramBroadcastSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Telegram broadcast payload' });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(503).json({
        error: 'TELEGRAM_BOT_TOKEN is not configured in server secrets.',
      });
    }

    const miniAppUrl = resolveMiniAppUrl(req);
    const text = formatJobAlertHtml(parsed.data.job, miniAppUrl);
    const inlineKeyboard = isPublicMiniAppUrl(miniAppUrl)
      ? [[{ text: 'Open & Apply in AddisWork', web_app: { url: miniAppUrl! } }]]
      : undefined;

    let sent = 0;
    let failed = 0;
    const errors: string[] = [];

    for (const chatId of parsed.data.chatIds) {
      try {
        const result = await sendTelegramMessage(botToken, { chatId, text, inlineKeyboard });
        if (result.ok) {
          sent += 1;
        } else {
          failed += 1;
          if (errors.length < 5) errors.push(`${chatId}: ${result.description || 'Rejected'}`);
        }
      } catch (err: unknown) {
        failed += 1;
        if (errors.length < 5) errors.push(`${chatId}: ${err instanceof Error ? err.message : 'Network error'}`);
      }
    }

    return res.json({ sent, failed, errors });
  });

  // Telegram Bot API Individual Dispatch (Server-Side Only — Token Never Sent to Client)
  app.post('/api/telegram/dispatch', rateLimit(20, 60_000), requireFirebaseAuth, async (req, res) => {
    const parsed = telegramDispatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid Telegram dispatch payload' });
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (!botToken) {
      return res.status(503).json({
        sent: false,
        configured: false,
        error: 'TELEGRAM_BOT_TOKEN is not configured in server secrets. Configure it to enable live Telegram Bot delivery.',
      });
    }

    try {
      const tgJson = await sendTelegramMessage(botToken, {
        chatId: parsed.data.chatId,
        text: parsed.data.text,
      });
      if (!tgJson.ok) {
        return res.status(502).json({
          sent: false,
          configured: true,
          error: tgJson.description || 'Telegram API rejected message',
        });
      }
      return res.json({ sent: true, configured: true, messageId: tgJson.result?.message_id });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reach Telegram API';
      return res.status(502).json({ sent: false, configured: true, error: msg });
    }
  });

  // Telegram Webhook Receiver (/start, /jobs, /search, /chatid, /tips, /help, inline callbacks)
  app.post('/api/telegram/webhook', rateLimit(120, 60_000), async (req, res) => {
    const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (expectedSecret) {
      const provided = req.headers['x-telegram-bot-api-secret-token'];
      if (provided !== expectedSecret) {
        return res.status(403).json({ error: 'Invalid webhook secret' });
      }
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    if (botToken && req.body) {
      await handleTelegramUpdate(req.body, {
        botToken,
        appUrl: resolveMiniAppUrl(req),
      }).catch((e) => console.error('Telegram webhook handler error:', e));
    }

    return res.json({ ok: true });
  });

  // Vite Dev Middleware or Static Production Build
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AddisWork server listening on http://0.0.0.0:${port}`);
    void autoStartTelegramBot();
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
