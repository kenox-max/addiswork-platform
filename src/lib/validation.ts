import { z } from 'zod';

export const ETHIOPIAN_CITIES = [
  'Addis Ababa',
  'Hawassa',
  'Adama',
  'Bahir Dar',
  'Mekelle',
  'Dire Dawa',
  'Jimma',
  'Gondar',
  'Dessie',
  'Bishoftu',
  'Shashamane',
  'Arba Minch',
  'Harar',
  'Jijiga',
  'Remote (Ethiopia)',
  'Other',
] as const;

export const JOB_CATEGORIES = [
  'Software Engineering',
  'Information Technology',
  'Accounting and Finance',
  'Business and Management',
  'Engineering',
  'Healthcare',
  'Education',
  'Marketing',
  'Customer Service',
  'Government and NGO',
  'Internship',
  'Graduate Trainee',
  'Other',
] as const;

export const EXPERIENCE_LEVELS = [
  'Internship / Student',
  'Fresh Graduate (0-1 yrs)',
  'Junior (1-3 yrs)',
  'Mid-Level (3-5 yrs)',
  'Senior (5-8 yrs)',
  'Lead / Principal (8+ yrs)',
] as const;

export const EDUCATION_LEVELS = [
  'High School / TVET',
  'Diploma',
  'Bachelor Degree (BSc / BA)',
  'Master Degree (MSc / MA / MBA)',
  'PhD / Doctorate',
  'Any Qualified',
] as const;

export const EMPLOYMENT_TYPES = [
  'Full-time',
  'Part-time',
  'Contract',
  'Internship',
  'Graduate Trainee',
  'Freelance / Consulting',
] as const;

export const APPLICATION_STATUSES = [
  'Submitted',
  'Under Review',
  'Shortlisted',
  'Interview',
  'Rejected',
  'Hired',
  'Withdrawn',
] as const;

export const REPORT_REASONS = [
  { value: 'fake_job', label: 'Fake or non-existent job' },
  { value: 'payment_scam', label: 'Requests registration or application fee' },
  { value: 'misleading', label: 'Misleading salary or job description' },
  { value: 'suspicious_employer', label: 'Suspicious or impersonating employer' },
  { value: 'expired', label: 'Position is already closed or expired' },
] as const;

/**
 * Validates Ethiopian phone numbers in +251 or local 09/07 formats.
 * Examples: +251911223344, +251711223344, 0911223344, 0711223344, +251-911-223344
 */
export function isValidEthiopianPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  if (!cleaned) return true; // optional when empty
  return /^(\+251|251|0)(9|7)\d{8}$/.test(cleaned);
}

export function normalizeEthiopianPhone(phone: string): string {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('+251')) return cleaned;
  if (cleaned.startsWith('251')) return `+${cleaned}`;
  if (cleaned.startsWith('0')) return `+251${cleaned.slice(1)}`;
  return cleaned;
}

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').max(200),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((val) => isValidEthiopianPhone(val), {
      message: 'Use Ethiopian format (+2519XXXXXXXX or 09XXXXXXXX / 07XXXXXXXX)',
    })
    .optional()
    .or(z.literal('')),
  role: z.enum(['job_seeker', 'employer']),
  city: z.string().trim().min(2, 'Select a city').max(80),
});

export interface ScamDetectionResult {
  suspiciousFlag: boolean;
  suspiciousReason: string;
  riskScore: number;
}

const SCAM_PATTERNS: Array<{ pattern: RegExp; reason: string; weight: number }> = [
  {
    pattern: /(registration\s*fee|application\s*fee|pay\s*before|processing\s*fee|training\s*fee|deposit\s*money)/i,
    reason: 'Requests upfront registration, processing, or training fees from applicants',
    weight: 60,
  },
  {
    pattern: /(send\s*(money|birr|etb)|telebirr\s*to\s*apply|cbe\s*birr\s*fee|western\s*union|moneygram)/i,
    reason: 'Mentions sending money or mobile wallet transfer during application',
    weight: 60,
  },
  {
    pattern: /(earn\s*50,?000\s*per\s*day|easy\s*money|guaranteed\s*visa|no\s*experience\s*needed\s*high\s*pay|whatsapp\s*only\s*urgent\s*cash)/i,
    reason: 'Contains unrealistic income or visa promises typical of scam postings',
    weight: 45,
  },
  {
    pattern: /(bank\s*pin|otp\s*code|password\s*required|national\s*id\s*photo\s*for\s*fee)/i,
    reason: 'Requests sensitive credentials or banking secrets',
    weight: 70,
  },
];

export function detectSuspiciousListing(input: {
  title: string;
  description: string;
  requirements?: string;
  externalUrl?: string;
}): ScamDetectionResult {
  const combined = `${input.title}\n${input.description}\n${input.requirements || ''}`;
  const reasons: string[] = [];
  let riskScore = 0;

  for (const rule of SCAM_PATTERNS) {
    if (rule.pattern.test(combined)) {
      reasons.push(rule.reason);
      riskScore += rule.weight;
    }
  }

  if (input.externalUrl && input.externalUrl.trim()) {
    try {
      const parsed = new URL(input.externalUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        reasons.push('External URL uses a non-HTTP protocol');
        riskScore += 40;
      }
    } catch {
      reasons.push('External application URL is malformed');
      riskScore += 30;
    }
  }

  const capped = Math.min(100, riskScore);
  return {
    suspiciousFlag: capped >= 40,
    suspiciousReason: reasons.join('; '),
    riskScore: capped,
  };
}

export interface CVPersonalInfo {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  city: string;
  linkedin?: string;
  portfolio?: string;
}

export interface CVEducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  startYear: string;
  endYear: string;
  gpa?: string;
}

export interface CVExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  highlights: string;
}

export interface CVProjectItem {
  id: string;
  name: string;
  role: string;
  link?: string;
  description: string;
}

export interface CVCertificationItem {
  id: string;
  name: string;
  issuer: string;
  year: string;
}

export interface CVLanguageItem {
  id: string;
  language: string;
  proficiency: string;
}

export interface CVReferenceItem {
  id: string;
  name: string;
  title: string;
  organization: string;
  contact: string;
}

export interface CandidateCVData {
  id: string;
  userId: string;
  title: string;
  template: 'modern' | 'minimal_ats' | 'graduate' | 'technical';
  personalInfo: CVPersonalInfo;
  summary: string;
  education: CVEducationItem[];
  experience: CVExperienceItem[];
  internships: CVExperienceItem[];
  skills: string[];
  projects: CVProjectItem[];
  certifications: CVCertificationItem[];
  languages: CVLanguageItem[];
  references: CVReferenceItem[];
  sectionOrder: string[];
  completenessScore: number;
}

export function calculateCvCompleteness(cv: Partial<CandidateCVData>): number {
  let score = 0;
  const p = cv.personalInfo;
  if (p?.fullName?.trim()) score += 10;
  if (p?.email?.trim()) score += 5;
  if (p?.phone?.trim()) score += 5;
  if (p?.city?.trim()) score += 5;
  if (p?.headline?.trim()) score += 5;
  if (cv.summary && cv.summary.trim().length >= 40) score += 15;
  if (cv.education && cv.education.length > 0) score += 15;
  if ((cv.experience && cv.experience.length > 0) || (cv.internships && cv.internships.length > 0)) score += 15;
  if (cv.skills && cv.skills.length >= 3) score += 10;
  if (cv.projects && cv.projects.length > 0) score += 5;
  if (cv.certifications && cv.certifications.length > 0) score += 5;
  if (cv.languages && cv.languages.length > 0) score += 5;
  return Math.min(100, score);
}

export function formatEtb(amount?: number): string {
  if (amount === undefined || amount === null || Number.isNaN(amount)) return 'Negotiable';
  return `${new Intl.NumberFormat('en-ET').format(amount)} ETB`;
}

export function generatePaymentReference(prefix = 'AW'): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const stamp = Date.now().toString().slice(-4);
  return `${prefix}-${stamp}-${rand}`;
}

export function isSafeHttpUrl(url?: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
