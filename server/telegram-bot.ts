import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };

export interface TelegramJobSummary {
  id: string;
  title: string;
  companyName: string;
  city: string;
  employmentType: string;
  experienceLevel: string;
  category: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency: string;
  deadline: string;
  isFeatured: boolean;
  skills: string[];
}

export interface TelegramInlineButton {
  text: string;
  url?: string;
  callback_data?: string;
  web_app?: { url: string };
}

export interface TelegramSendOptions {
  chatId: string | number;
  text: string;
  inlineKeyboard?: TelegramInlineButton[][];
}

export interface TelegramUpdatePayload {
  update_id?: number;
  message?: {
    message_id?: number;
    chat?: { id: number | string; type?: string; first_name?: string; username?: string };
    from?: { id: number | string; first_name?: string; username?: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    from?: { id: number | string; first_name?: string; username?: string };
    message?: { chat?: { id: number | string } };
    data?: string;
  };
}

export function escapeTelegramHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readFsString(fields: Record<string, Record<string, unknown>>, key: string): string {
  const val = fields[key]?.stringValue;
  return typeof val === 'string' ? val : '';
}

function readFsBool(fields: Record<string, Record<string, unknown>>, key: string): boolean {
  return fields[key]?.booleanValue === true;
}

function readFsNumber(fields: Record<string, Record<string, unknown>>, key: string): number | undefined {
  const f = fields[key];
  if (!f) return undefined;
  if (typeof f.integerValue === 'string' || typeof f.integerValue === 'number') {
    const n = Number(f.integerValue);
    return Number.isFinite(n) ? n : undefined;
  }
  if (typeof f.doubleValue === 'number') {
    return Number.isFinite(f.doubleValue) ? f.doubleValue : undefined;
  }
  return undefined;
}

function readFsStringArray(fields: Record<string, Record<string, unknown>>, key: string): string[] {
  const values = (fields[key]?.arrayValue as { values?: Array<{ stringValue?: string }> } | undefined)?.values;
  if (!Array.isArray(values)) return [];
  return values.map((v) => v.stringValue).filter((s): s is string => typeof s === 'string');
}

/**
 * Fetches publicly approved jobs via Firestore REST API (no IAM key required since
 * approved job listings are publicly readable under firestore.rules).
 */
export async function fetchApprovedJobsPublicRest(keyword?: string, maxResults = 5): Promise<TelegramJobSummary[]> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:runQuery?key=${firebaseConfig.apiKey}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'jobs' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'status' },
            op: 'EQUAL',
            value: { stringValue: 'approved' },
          },
        },
        limit: 40,
      },
    }),
  });

  if (!resp.ok) {
    return [];
  }

  const rows = (await resp.json()) as Array<{
    document?: { name?: string; fields?: Record<string, Record<string, unknown>> };
  }>;

  const jobs: TelegramJobSummary[] = [];
  for (const row of rows) {
    const doc = row.document;
    if (!doc?.fields) continue;
    const fields = doc.fields;
    const docId = doc.name?.split('/').pop() || '';
    jobs.push({
      id: readFsString(fields, 'id') || docId,
      title: readFsString(fields, 'title'),
      companyName: readFsString(fields, 'companyName'),
      city: readFsString(fields, 'city'),
      employmentType: readFsString(fields, 'employmentType'),
      experienceLevel: readFsString(fields, 'experienceLevel'),
      category: readFsString(fields, 'category'),
      salaryMin: readFsNumber(fields, 'salaryMin'),
      salaryMax: readFsNumber(fields, 'salaryMax'),
      salaryCurrency: readFsString(fields, 'salaryCurrency') || 'ETB',
      deadline: readFsString(fields, 'deadline'),
      isFeatured: readFsBool(fields, 'isFeatured'),
      skills: readFsStringArray(fields, 'skills'),
    });
  }

  const term = (keyword || '').trim().toLowerCase();
  const filtered = term
    ? jobs.filter((j) =>
        `${j.title} ${j.companyName} ${j.city} ${j.category} ${j.skills.join(' ')}`
          .toLowerCase()
          .includes(term),
      )
    : jobs;

  return filtered
    .sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured))
    .slice(0, maxResults);
}

export function formatSalaryRange(job: Pick<TelegramJobSummary, 'salaryMin' | 'salaryMax' | 'salaryCurrency'>): string {
  if (job.salaryMin && job.salaryMax) {
    return `${job.salaryMin.toLocaleString('en-US')} - ${job.salaryMax.toLocaleString('en-US')} ${job.salaryCurrency}`;
  }
  if (job.salaryMin) {
    return `From ${job.salaryMin.toLocaleString('en-US')} ${job.salaryCurrency}`;
  }
  return 'Negotiable';
}

export function formatJobAlertHtml(job: TelegramJobSummary, appUrl?: string): string {
  const header = job.isFeatured ? '★ Featured Job Opportunity' : 'New Job Alert on AddisWork';
  const lines = [
    `<b>${escapeTelegramHtml(header)}</b>`,
    '',
    `<b>${escapeTelegramHtml(job.title)}</b>`,
    `Company: ${escapeTelegramHtml(job.companyName)}`,
    `Location: ${escapeTelegramHtml(job.city)} · ${escapeTelegramHtml(job.employmentType)}`,
    `Level: ${escapeTelegramHtml(job.experienceLevel)}`,
    `Salary: ${escapeTelegramHtml(formatSalaryRange(job))}`,
    `Deadline: ${escapeTelegramHtml(job.deadline)}`,
  ];
  if (appUrl && appUrl.startsWith('https://')) {
    lines.push('', `<a href="${escapeTelegramHtml(appUrl)}">Open AddisWork to Apply</a>`);
  }
  return lines.join('\n');
}

export async function callTelegramApi<T = Record<string, unknown>>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>,
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const resp = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload || {}),
  });
  return (await resp.json()) as { ok: boolean; result?: T; description?: string };
}

export async function sendTelegramMessage(botToken: string, opts: TelegramSendOptions) {
  const payload: Record<string, unknown> = {
    chat_id: opts.chatId,
    text: opts.text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (opts.inlineKeyboard && opts.inlineKeyboard.length > 0) {
    payload.reply_markup = { inline_keyboard: opts.inlineKeyboard };
  }
  return callTelegramApi<{ message_id: number }>(botToken, 'sendMessage', payload);
}

export function isPrivateOrPreviewUrl(url?: string | null): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  return (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('ais-dev-') ||
    lower.includes('ais-pre-')
  );
}

const BOT_COMMANDS = [
  { command: 'start', description: 'Connect your AddisWork account and get Chat ID' },
  { command: 'jobs', description: 'View latest approved Ethiopian job openings' },
  { command: 'search', description: 'Search jobs by keyword or city (e.g. /search Addis)' },
  { command: 'chatid', description: 'Show your numeric Telegram Chat ID' },
  { command: 'tips', description: 'Ethiopian CV & interview preparation tips' },
  { command: 'help', description: 'List available AddisWork Bot commands' },
];

export const DEFAULT_PUBLIC_APP_URL = 'https://addiswork-platform.vercel.app';
let runtimeMiniAppUrl: string | undefined;

export function isPublicMiniAppUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith('https://') && !isPrivateOrPreviewUrl(url));
}

export function getActivePublicSiteUrl(explicitUrl?: string | null): string {
  const candidates = [
    explicitUrl?.trim(),
    runtimeMiniAppUrl,
    process.env.MINI_APP_URL?.trim(),
    process.env.APP_URL?.trim(),
  ];
  for (const c of candidates) {
    if (isPublicMiniAppUrl(c)) {
      return c!.replace(/\/+$/, '');
    }
  }
  return DEFAULT_PUBLIC_APP_URL;
}

export async function setupTelegramBot(
  botToken: string,
  webhookUrl?: string,
  secretToken?: string,
  mode: 'auto' | 'webhook' | 'polling' = 'auto',
  miniAppUrl?: string,
) {
  const commandsResult = await callTelegramApi(botToken, 'setMyCommands', {
    commands: BOT_COMMANDS,
  });

  const usePolling =
    mode === 'polling' ||
    (mode !== 'webhook' && (!webhookUrl || !webhookUrl.startsWith('https://') || isPrivateOrPreviewUrl(webhookUrl)));

  let webhookResult: { ok: boolean; description?: string } | null = null;

  if (usePolling) {
    await callTelegramApi(botToken, 'deleteWebhook', { drop_pending_updates: true }).catch(() => undefined);
    startTelegramPollingLoop(botToken);
  } else if (webhookUrl && webhookUrl.startsWith('https://')) {
    stopTelegramPolling();
    const body: Record<string, unknown> = {
      url: webhookUrl,
      allowed_updates: ['message', 'callback_query'],
    };
    if (secretToken) {
      body.secret_token = secretToken;
    }
    webhookResult = await callTelegramApi(botToken, 'setWebhook', body);
  }

  let menuButtonConfigured = false;
  let menuButtonError: string | undefined;
  if (miniAppUrl && isPublicMiniAppUrl(miniAppUrl)) {
    runtimeMiniAppUrl = miniAppUrl.replace(/\/+$/, '');
  }
  const resolvedMiniApp = getActivePublicSiteUrl(miniAppUrl);
  if (isPublicMiniAppUrl(resolvedMiniApp)) {
    const menuResp = await callTelegramApi(botToken, 'setChatMenuButton', {
      menu_button: {
        type: 'web_app',
        text: 'Open App',
        web_app: { url: resolvedMiniApp },
      },
    });
    menuButtonConfigured = menuResp.ok;
    if (!menuResp.ok) menuButtonError = menuResp.description;
  }

  const me = await callTelegramApi<{ id: number; username: string; first_name: string }>(botToken, 'getMe');
  const webhookInfo = await callTelegramApi<{ url: string; pending_update_count: number; last_error_message?: string }>(
    botToken,
    'getWebhookInfo',
  );

  return {
    mode: usePolling ? ('polling' as const) : ('webhook' as const),
    pollingActive: isTelegramPollingActive(),
    commandsConfigured: commandsResult.ok,
    webhookConfigured: webhookResult?.ok ?? false,
    webhookError: webhookResult && !webhookResult.ok ? webhookResult.description : undefined,
    menuButtonConfigured,
    menuButtonError,
    bot: me.ok ? me.result : null,
    webhook: webhookInfo.ok ? webhookInfo.result : null,
  };
}

export function buildBotWelcomeReply(chatId: string | number, firstName?: string, appUrl?: string): {
  text: string;
  inlineKeyboard: TelegramInlineButton[][];
} {
  const greeting = firstName ? `Selam ${escapeTelegramHtml(firstName)}` : 'Selam';
  const text = [
    `<b>${greeting} — Welcome to AddisWork Job Alerts</b>`,
    '',
    `Your Telegram Chat ID is: <code>${escapeTelegramHtml(String(chatId))}</code>`,
    '(Tap the number above to copy it.)',
    '',
    '<b>How to connect alerts:</b>',
    '1. Open AddisWork &gt; Dashboard &gt; Telegram Alerts',
    '2. Paste your Chat ID and choose cities, categories, and frequency',
    '3. Click Save Preferences &amp; Send Test Alert',
    '',
    'Use /jobs to browse current openings or /search followed by a keyword (example: <code>/search Engineering</code>).',
  ].join('\n');

  const inlineKeyboard: TelegramInlineButton[][] = [
    [
      { text: 'Latest Jobs', callback_data: 'cmd_jobs' },
      { text: 'CV Tips', callback_data: 'cmd_tips' },
    ],
  ];
  if (isPublicMiniAppUrl(appUrl)) {
    inlineKeyboard.push([{ text: 'Open AddisWork App', web_app: { url: appUrl! } }]);
  }

  return { text, inlineKeyboard };
}

export async function handleTelegramUpdate(
  update: TelegramUpdatePayload,
  config: { botToken: string; appUrl?: string },
): Promise<void> {
  const { botToken, appUrl } = config;

  // Handle inline button callbacks
  if (update.callback_query) {
    const cb = update.callback_query;
    await callTelegramApi(botToken, 'answerCallbackQuery', { callback_query_id: cb.id }).catch(() => undefined);
    const chatId = cb.message?.chat?.id ?? cb.from?.id;
    if (!chatId) return;

    if (cb.data === 'cmd_jobs') {
      await sendLatestJobsToChat(botToken, chatId, undefined, appUrl);
    } else if (cb.data === 'cmd_tips') {
      await sendTipsToChat(botToken, chatId);
    }
    return;
  }

  const msg = update.message;
  const chatId = msg?.chat?.id;
  if (!chatId || !msg?.text) return;

  const rawText = msg.text.trim();
  const [rawCommand, ...rest] = rawText.split(/\s+/);
  const command = rawCommand.split('@')[0].toLowerCase();
  const arg = rest.join(' ').trim();

  if (command === '/start') {
    const welcome = buildBotWelcomeReply(chatId, msg.from?.first_name || msg.chat?.first_name, appUrl);
    await sendTelegramMessage(botToken, {
      chatId,
      text: welcome.text,
      inlineKeyboard: welcome.inlineKeyboard,
    });
    return;
  }

  if (command === '/chatid') {
    const uname = msg.from?.username ? `@${escapeTelegramHtml(msg.from.username)}` : 'Not set';
    await sendTelegramMessage(botToken, {
      chatId,
      text: [
        '<b>Your Telegram Connection Details</b>',
        `Chat ID: <code>${escapeTelegramHtml(String(chatId))}</code>`,
        `Username: ${uname}`,
      ].join('\n'),
    });
    return;
  }

  if (command === '/jobs') {
    await sendLatestJobsToChat(botToken, chatId, undefined, appUrl);
    return;
  }

  if (command === '/search') {
    if (!arg) {
      await sendTelegramMessage(botToken, {
        chatId,
        text: 'Add a keyword or Ethiopian city after /search. Example:\n<code>/search Software</code> or <code>/search Hawassa</code>',
      });
      return;
    }
    await sendLatestJobsToChat(botToken, chatId, arg, appUrl);
    return;
  }

  if (command === '/tips') {
    await sendTipsToChat(botToken, chatId);
    return;
  }

  if (command === '/help') {
    await sendTelegramMessage(botToken, {
      chatId,
      text: [
        '<b>AddisWork Bot Commands</b>',
        '/start — Welcome guide &amp; your Chat ID',
        '/jobs — View latest approved openings',
        '/search &lt;keyword&gt; — Filter jobs by skill, title, or city',
        '/chatid — Copy your numeric Chat ID',
        '/tips — Ethiopian CV &amp; anti-scam tips',
      ].join('\n'),
    });
    return;
  }

  // Fallback for regular text messages
  await sendTelegramMessage(botToken, {
    chatId,
    text: `Your Chat ID is <code>${escapeTelegramHtml(String(chatId))}</code>. Send /jobs for open roles, /search &lt;keyword&gt; to filter, or /help for all commands.`,
  });
}

async function sendLatestJobsToChat(
  botToken: string,
  chatId: string | number,
  keyword?: string,
  appUrl?: string,
) {
  const jobs = await fetchApprovedJobsPublicRest(keyword, 5);
  if (jobs.length === 0) {
    const msg = keyword
      ? `No active approved jobs matched "<b>${escapeTelegramHtml(keyword)}</b>". Try /jobs to view all recent openings.`
      : 'No approved jobs are published right now. Open AddisWork and initialize or post listings.';
    await sendTelegramMessage(botToken, { chatId, text: msg });
    return;
  }

  const header = keyword
    ? `<b>Top ${jobs.length} Ethiopian Jobs matching "${escapeTelegramHtml(keyword)}"</b>`
    : `<b>Latest ${jobs.length} Approved Jobs on AddisWork</b>`;

  const blocks = jobs.map((job, i) =>
    [
      `${i + 1}. <b>${escapeTelegramHtml(job.title)}</b>${job.isFeatured ? ' ★' : ''}`,
      `   ${escapeTelegramHtml(job.companyName)} · ${escapeTelegramHtml(job.city)}`,
      `   ${escapeTelegramHtml(job.employmentType)} · ${escapeTelegramHtml(formatSalaryRange(job))} · Due ${escapeTelegramHtml(job.deadline)}`,
    ].join('\n'),
  );

  const inlineKeyboard: TelegramInlineButton[][] = [];
  if (isPublicMiniAppUrl(appUrl)) {
    inlineKeyboard.push([{ text: 'Open & Apply in AddisWork', web_app: { url: appUrl! } }]);
  }

  await sendTelegramMessage(botToken, {
    chatId,
    text: `${header}\n\n${blocks.join('\n\n')}`,
    inlineKeyboard,
  });
}

async function sendTipsToChat(botToken: string, chatId: string | number) {
  await sendTelegramMessage(botToken, {
    chatId,
    text: [
      '<b>Ethiopian Career &amp; Anti-Scam Tips</b>',
      '1. Never pay registration, training, or processing fees to apply for a job.',
      '2. Tailor your CV summary and top skills to match the job posting keywords.',
      '3. Export your AddisWork CV as a clean A4 PDF before applying to NGOs and banks.',
      '4. Track deadlines and interview dates inside your AddisWork Tracker.',
    ].join('\n'),
  });
}

let pollingActive = false;

export function isTelegramPollingActive(): boolean {
  return pollingActive;
}

export function stopTelegramPolling(): void {
  pollingActive = false;
}

export function startTelegramPollingLoop(botToken: string): void {
  if (!botToken || pollingActive) return;

  pollingActive = true;
  let offset = 0;
  console.log('AddisWork Telegram Bot polling started.');

  const loop = async () => {
    while (pollingActive) {
      try {
        const res = await callTelegramApi<Array<TelegramUpdatePayload>>(botToken, 'getUpdates', {
          offset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query'],
        });
        if (!res.ok) {
          const desc = res.description || '';
          if (desc.includes('terminated by other getUpdates')) {
            console.warn('Telegram polling conflict (another instance active); backing off 15s.');
            await new Promise((r) => setTimeout(r, 15000));
            continue;
          }
          if (desc.includes("can't use getUpdates method while webhook is active")) {
            await callTelegramApi(botToken, 'deleteWebhook', { drop_pending_updates: false }).catch(() => undefined);
            await new Promise((r) => setTimeout(r, 1000));
            continue;
          }
        }
        if (res.ok && Array.isArray(res.result)) {
          for (const upd of res.result) {
            if (typeof upd.update_id === 'number') {
              offset = Math.max(offset, upd.update_id + 1);
            }
            await handleTelegramUpdate(upd, {
              botToken,
              appUrl: getActivePublicSiteUrl(),
            });
          }
        }
      } catch (err) {
        console.error('Telegram polling error:', err);
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  };

  void loop();
}

export async function autoStartTelegramBot(): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  if (!botToken) return;

  const explicitPolling = process.env.TELEGRAM_BOT_POLLING === 'true';
  const appUrl = process.env.APP_URL?.trim();
  const isPublicHost = Boolean(appUrl && appUrl.startsWith('https://') && !isPrivateOrPreviewUrl(appUrl));
  const activePublicSite = getActivePublicSiteUrl();

  try {
    const webhookInfo = await callTelegramApi<{ url?: string; last_error_message?: string }>(botToken, 'getWebhookInfo');
    const existingWebhookUrl = webhookInfo.ok ? webhookInfo.result?.url || '' : '';

    if (explicitPolling || !isPublicHost) {
      if (existingWebhookUrl && (isPrivateOrPreviewUrl(existingWebhookUrl) || !isPublicHost)) {
        console.log('Clearing unreachable preview webhook and starting live Telegram polling...');
        await callTelegramApi(botToken, 'deleteWebhook', { drop_pending_updates: true });
      }
      await callTelegramApi(botToken, 'setMyCommands', { commands: BOT_COMMANDS }).catch(() => undefined);
      await callTelegramApi(botToken, 'setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'Open App',
          web_app: { url: activePublicSite },
        },
      }).catch(() => undefined);
      startTelegramPollingLoop(botToken);
      return;
    }

    // Public HTTPS host (e.g. Render) — ensure commands, menu button, and webhook are active
    const targetWebhook = `${appUrl!.replace(/\/+$/, '')}/api/telegram/webhook`;
    if (existingWebhookUrl !== targetWebhook) {
      await setupTelegramBot(botToken, targetWebhook, process.env.TELEGRAM_WEBHOOK_SECRET, 'webhook', activePublicSite);
    }
  } catch (err) {
    console.error('Telegram bot startup check failed:', err);
  }
}
