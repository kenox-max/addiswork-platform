import { describe, expect, it } from 'vitest';
import {
  calculateCvCompleteness,
  detectSuspiciousListing,
  formatEtb,
  generatePaymentReference,
  isSafeHttpUrl,
  isValidEthiopianPhone,
  normalizeEthiopianPhone,
  registerSchema,
} from './validation';

describe('Ethiopian Phone Validation & Normalization', () => {
  it('accepts valid +251, 09, and 07 Ethiopian mobile formats', () => {
    expect(isValidEthiopianPhone('+251911223344')).toBe(true);
    expect(isValidEthiopianPhone('+251 711 22 33 44')).toBe(true);
    expect(isValidEthiopianPhone('0911223344')).toBe(true);
    expect(isValidEthiopianPhone('0712345678')).toBe(true);
    expect(isValidEthiopianPhone('251911223344')).toBe(true);
    expect(isValidEthiopianPhone('')).toBe(true);
  });

  it('rejects non-Ethiopian or malformed numbers', () => {
    expect(isValidEthiopianPhone('+14155551234')).toBe(false);
    expect(isValidEthiopianPhone('0811223344')).toBe(false);
    expect(isValidEthiopianPhone('09112233')).toBe(false);
    expect(isValidEthiopianPhone('abc12345')).toBe(false);
  });

  it('normalizes Ethiopian mobile numbers into +251 format', () => {
    expect(normalizeEthiopianPhone('0911-22-33-44')).toBe('+251911223344');
    expect(normalizeEthiopianPhone('0712345678')).toBe('+251712345678');
    expect(normalizeEthiopianPhone('251911223344')).toBe('+251911223344');
    expect(normalizeEthiopianPhone('+251911223344')).toBe('+251911223344');
  });

  it('validates registration payload with Zod schema', () => {
    const valid = registerSchema.safeParse({
      fullName: 'Abebe Bikila',
      email: 'abebe@example.et',
      password: 'StrongPassword123',
      phone: '0911223344',
      role: 'job_seeker',
      city: 'Addis Ababa',
    });
    expect(valid.success).toBe(true);

    const invalid = registerSchema.safeParse({
      fullName: 'A',
      email: 'bad-email',
      password: '123',
      phone: '+441234567',
      role: 'admin',
      city: '',
    });
    expect(invalid.success).toBe(false);
  });
});

describe('Anti-Scam Listing Detection', () => {
  it('flags job listings requesting registration or Telebirr fees', () => {
    const res = detectSuspiciousListing({
      title: 'Urgent Administrative Clerk',
      description: 'Send 500 ETB via Telebirr to apply. Registration fee required before interview.',
    });
    expect(res.suspiciousFlag).toBe(true);
    expect(res.riskScore).toBeGreaterThanOrEqual(40);
    expect(res.suspiciousReason.length).toBeGreaterThan(0);
  });

  it('flags malformed or non-HTTP external application URLs', () => {
    const res = detectSuspiciousListing({
      title: 'Software Engineer',
      description: 'Join our backend team building fintech systems in Addis Ababa.',
      externalUrl: 'javascript:alert(1)',
    });
    expect(res.suspiciousFlag).toBe(true);
    expect(res.riskScore).toBeGreaterThanOrEqual(40);
  });

  it('passes legitimate Ethiopian job listings cleanly', () => {
    const res = detectSuspiciousListing({
      title: 'Senior Backend Engineer (Go / TypeScript)',
      description:
        'Build distributed payment settlement services in Addis Ababa. Competitive ETB salary, health coverage, and hybrid schedule.',
      requirements: 'BSc in Computer Science and 4+ years of production backend experience.',
      externalUrl: 'https://careers.example.et/jobs/backend',
    });
    expect(res.suspiciousFlag).toBe(false);
    expect(res.riskScore).toBe(0);
  });
});

describe('CV Completeness, Formatting, and URL Safety', () => {
  it('computes accurate CV completeness score capped at 100', () => {
    const emptyScore = calculateCvCompleteness({});
    expect(emptyScore).toBe(0);

    const fullScore = calculateCvCompleteness({
      personalInfo: {
        fullName: 'Selamawit Tadesse',
        email: 'selam@example.et',
        phone: '+251911001122',
        city: 'Addis Ababa',
        headline: 'Full-Stack Software Engineer',
      },
      summary: 'Results-driven software engineer with four years of experience shipping scalable React and Node.js systems.',
      education: [
        {
          id: 'edu1',
          institution: 'Addis Ababa University',
          degree: 'BSc',
          field: 'Computer Science',
          startYear: '2016',
          endYear: '2020',
        },
      ],
      experience: [
        {
          id: 'exp1',
          company: 'Addis Tech',
          role: 'Software Engineer',
          location: 'Addis Ababa',
          startDate: '2021',
          endDate: 'Present',
          highlights: 'Delivered payment integrations.',
        },
      ],
      skills: ['TypeScript', 'React', 'PostgreSQL'],
      projects: [{ id: 'p1', name: 'Fintech SDK', role: 'Lead', description: 'Built payment SDK' }],
      certifications: [{ id: 'c1', name: 'AWS Solutions Architect', issuer: 'AWS', year: '2024' }],
      languages: [{ id: 'l1', language: 'Amharic', proficiency: 'Native' }],
    });
    expect(fullScore).toBe(100);
  });

  it('formats ETB salaries and generates unique payment references', () => {
    expect(formatEtb(45000)).toContain('45,000');
    expect(formatEtb(45000)).toContain('ETB');
    expect(formatEtb(undefined)).toBe('Negotiable');

    const refA = generatePaymentReference('AW');
    const refB = generatePaymentReference('AW');
    expect(refA.startsWith('AW-')).toBe(true);
    expect(refA).not.toBe(refB);
  });

  it('allows only http and https URLs', () => {
    expect(isSafeHttpUrl('https://addiswork.et/apply')).toBe(true);
    expect(isSafeHttpUrl('http://localhost:3000')).toBe(true);
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('')).toBe(false);
  });
});
