import { Timestamp } from 'firebase/firestore';
import type {
  CVCertificationItem,
  CVEducationItem,
  CVExperienceItem,
  CVLanguageItem,
  CVPersonalInfo,
  CVProjectItem,
  CVReferenceItem,
} from '../lib/validation.ts';

export type UserRole = 'job_seeker' | 'employer' | 'admin';

export type ApplicationStatus =
  | 'Submitted'
  | 'Under Review'
  | 'Shortlisted'
  | 'Interview'
  | 'Rejected'
  | 'Hired'
  | 'Withdrawn';

export interface UserProfile {
  uid: string;
  email: string;
  phone?: string;
  fullName: string;
  role: UserRole;
  city: string;
  headline?: string;
  bio?: string;
  educationLevel?: string;
  experienceLevel?: string;
  skills?: string[];
  isPremium: boolean;
  premiumPlanId?: string;
  premiumExpiresAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  industry: string;
  city: string;
  website?: string;
  description: string;
  logoInitials?: string;
  logoColor?: string;
  verificationStatus: 'unverified' | 'pending' | 'verified' | 'rejected';
  verificationNote?: string;
  jobLimit: number;
  isPremiumEmployer: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CompanyVerification {
  companyId: string;
  ownerId: string;
  tinNumber: string;
  licenseRef: string;
  contactPerson?: string;
  contactPhone?: string;
  status: 'pending' | 'verified' | 'rejected';
  reviewerNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobListing {
  id: string;
  companyId: string;
  employerId: string;
  companyName: string;
  companyVerified: boolean;
  title: string;
  description: string;
  responsibilities?: string;
  requirements?: string;
  qualifications?: string;
  category: string;
  experienceLevel: string;
  educationLevel?: string;
  employmentType: string;
  workMode: 'onsite' | 'hybrid' | 'remote';
  city: string;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency: string;
  vacancies: number;
  skills?: string[];
  applicationMethod: 'platform' | 'external';
  externalUrl?: string;
  questions?: string[];
  deadline: string;
  status: 'pending' | 'approved' | 'rejected' | 'suspended' | 'expired';
  isFeatured: boolean;
  reportCount: number;
  suspiciousFlag: boolean;
  suspiciousReason?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyId: string;
  companyName: string;
  employerId: string;
  applicantId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone?: string;
  cvId?: string;
  cvTitle?: string;
  cvSummaryText?: string;
  uploadedCvName?: string;
  uploadedCvDataUrl?: string;
  coverLetter: string;
  answers?: string[];
  status: ApplicationStatus;
  employerNotes?: string;
  interviewDate?: string;
  deadline?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CandidateCV {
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavedJob {
  id: string;
  userId: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  city: string;
  deadline?: string;
  createdAt?: Timestamp;
}

export interface TrackedApplication {
  id: string;
  userId: string;
  source: 'external';
  jobTitle: string;
  companyName: string;
  city?: string;
  externalUrl?: string;
  status: ApplicationStatus;
  appliedDate: string;
  deadline?: string;
  interviewDate?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NotificationItem {
  id: string;
  userId: string;
  senderId: string;
  title: string;
  message: string;
  type: 'application' | 'job' | 'payment' | 'system';
  read: boolean;
  createdAt?: Timestamp;
}

export interface TelegramAlertConfig {
  userId: string;
  telegramUsername?: string;
  chatId?: string;
  verificationCode?: string;
  connected: boolean;
  enabled: boolean;
  frequency: 'instant' | 'daily' | 'weekly';
  categories: string[];
  cities: string[];
  experienceLevels: string[];
  notifyDeadlines: boolean;
  notifyStatusUpdates: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  audience: 'job_seeker' | 'employer';
  priceEtb: number;
  durationDays: number;
  description: string;
  features: string[];
  jobPostLimit?: number;
  featuredCredits?: number;
  active: boolean;
  updatedAt?: Timestamp;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  planId: string;
  planName: string;
  targetType: 'subscription' | 'featured_job' | 'cv_review';
  targetId?: string;
  amountEtb: number;
  provider: 'telebirr' | 'cbe_birr' | 'bank_transfer';
  referenceCode: string;
  transactionId: string;
  proofNote?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface JobReport {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  reporterId: string;
  reason: 'fake_job' | 'payment_scam' | 'misleading' | 'suspicious_employer' | 'expired';
  details: string;
  status: 'open' | 'resolved' | 'dismissed';
  resolutionNote?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CvReviewRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  cvId: string;
  cvTitle: string;
  notes?: string;
  status: 'pending' | 'in_review' | 'completed';
  reviewerFeedback?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlatformSettings {
  platformName: string;
  contactEmail: string;
  contactPhone?: string;
  freeJobLimit: number;
  featuredPriceEtb: number;
  cvReviewPriceEtb: number;
  telebirrMerchant: string;
  cbeAccount: string;
  telegramBotUsername?: string;
  telegramAlertsEnabled: boolean;
  updatedAt?: Timestamp;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt?: Timestamp;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'new' | 'reviewed';
  createdAt?: Timestamp;
}
