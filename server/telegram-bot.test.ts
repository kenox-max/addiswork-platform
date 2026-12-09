import { describe, expect, it } from 'vitest';
import {
  buildBotWelcomeReply,
  escapeTelegramHtml,
  formatJobAlertHtml,
  formatSalaryRange,
  getActivePublicSiteUrl,
  isPrivateOrPreviewUrl,
} from './telegram-bot';

describe('Telegram Bot Engine Helpers', () => {
  it('detects preview and local URLs that require polling instead of webhooks', () => {
    expect(isPrivateOrPreviewUrl('https://ais-dev-abc.europe-west2.run.app')).toBe(true);
    expect(isPrivateOrPreviewUrl('https://ais-pre-abc.europe-west2.run.app')).toBe(true);
    expect(isPrivateOrPreviewUrl('http://localhost:3000')).toBe(true);
    expect(isPrivateOrPreviewUrl(undefined)).toBe(true);
    expect(isPrivateOrPreviewUrl('https://addiswork-platform.onrender.com')).toBe(false);
    expect(isPrivateOrPreviewUrl('https://addiswork-platform.vercel.app')).toBe(false);
  });

  it('resolves public site URL cleanly without leaking preview URLs', () => {
    expect(getActivePublicSiteUrl('https://addiswork-platform.vercel.app/')).toBe('https://addiswork-platform.vercel.app');
    expect(getActivePublicSiteUrl('https://ais-dev-abc.europe-west2.run.app')).toBe('https://addiswork-platform.vercel.app');
  });

  it('escapes HTML special characters safely for Telegram HTML parse mode', () => {
    expect(escapeTelegramHtml('<script>alert("x")</script> & Sons')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Sons',
    );
  });

  it('builds welcome reply containing Chat ID and Mini App web_app keyboard for public HTTPS URLs', () => {
    const reply = buildBotWelcomeReply(99887766, 'Dawit', 'https://addiswork.et');
    expect(reply.text).toContain('99887766');
    expect(reply.text).toContain('Selam Dawit');
    expect(reply.inlineKeyboard.length).toBe(2);
    expect(reply.inlineKeyboard[1][0].web_app?.url).toBe('https://addiswork.et');

    const previewReply = buildBotWelcomeReply(1122, 'Sara', 'https://ais-dev-abc.europe-west2.run.app');
    expect(previewReply.inlineKeyboard.length).toBe(1);
  });

  it('formats salary range and job alert HTML cards safely', () => {
    expect(formatSalaryRange({ salaryMin: 25000, salaryMax: 40000, salaryCurrency: 'ETB' })).toBe(
      '25,000 - 40,000 ETB',
    );
    expect(formatSalaryRange({ salaryCurrency: 'ETB' })).toBe('Negotiable');

    const html = formatJobAlertHtml(
      {
        id: 'job1',
        title: 'Senior Dev <Go & TS>',
        companyName: 'EthioPay',
        city: 'Addis Ababa',
        employmentType: 'Full-time',
        experienceLevel: 'Senior (5-8 yrs)',
        category: 'Software Engineering',
        salaryMin: 50000,
        salaryMax: 75000,
        salaryCurrency: 'ETB',
        deadline: '2026-12-30',
        isFeatured: true,
        skills: ['Go', 'TypeScript'],
      },
      'https://addiswork.et',
    );
    expect(html).toContain('★ Featured Job Opportunity');
    expect(html).toContain('Senior Dev &lt;Go &amp; TS&gt;');
    expect(html).toContain('Addis Ababa');
    expect(html).toContain('https://addiswork.et');
  });
});
