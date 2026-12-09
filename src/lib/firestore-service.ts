import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  ApplicationStatus,
  AuditLog,
  CandidateCV,
  Company,
  CompanyVerification,
  ContactMessage,
  CvReviewRequest,
  JobApplication,
  JobListing,
  JobReport,
  NotificationItem,
  PaymentRecord,
  PlatformSettings,
  SavedJob,
  SubscriptionPlan,
  TelegramAlertConfig,
  TrackedApplication,
  UserProfile,
} from '../types/platform.ts';

export const DEFAULT_PLATFORM_SETTINGS: Omit<PlatformSettings, 'updatedAt'> = {
  platformName: 'AddisWork',
  contactEmail: 'support@addiswork.et',
  contactPhone: '+251 11 555 0192',
  freeJobLimit: 3,
  featuredPriceEtb: 1500,
  cvReviewPriceEtb: 650,
  telebirrMerchant: 'Telebirr Merchant 884210 (AddisWork PLC)',
  cbeAccount: 'CBE 1000482910442 (AddisWork PLC)',
  telegramBotUsername: '@AddisWorkAlertsBot',
  telegramAlertsEnabled: true,
};

export const DEFAULT_PLANS: Array<Omit<SubscriptionPlan, 'updatedAt'>> = [
  {
    id: 'plan_seeker_free',
    name: 'Job Seeker Free',
    audience: 'job_seeker',
    priceEtb: 0,
    durationDays: 3650,
    description: 'Essential tools to search verified jobs, apply, and build an ATS-ready CV.',
    features: [
      'Unlimited job browsing and search across Ethiopia',
      'Apply with saved CV or PDF upload',
      'Modern & Minimal ATS CV templates + A4 PDF download',
      'Kanban, list, and calendar application tracker',
      'Save jobs & basic Telegram job alerts',
    ],
    active: true,
  },
  {
    id: 'plan_seeker_pro',
    name: 'Career Pro',
    audience: 'job_seeker',
    priceEtb: 490,
    durationDays: 30,
    description: 'For graduates and professionals seeking AI optimization and priority reviews.',
    features: [
      'All 4 CV templates (Modern, Minimal ATS, Graduate, Technical)',
      'AI-powered CV summary, bullet optimization & cover letter generator',
      'ATS keyword match analysis against target job listings',
      'Instant Telegram alerts & deadline reminders',
      'Priority CV review eligibility',
    ],
    active: true,
  },
  {
    id: 'plan_employer_free',
    name: 'Employer Starter',
    audience: 'employer',
    priceEtb: 0,
    durationDays: 3650,
    description: 'For Ethiopian startups, SMEs, and NGOs starting their hiring pipeline.',
    features: [
      'Company profile & TIN verification badge workflow',
      'Up to 3 active job postings',
      'Applicant tracking: Shortlist, Interview, Hire, Reject',
      'Private recruitment notes & screening questions',
    ],
    jobPostLimit: 3,
    featuredCredits: 0,
    active: true,
  },
  {
    id: 'plan_employer_growth',
    name: 'Recruiter Pro',
    audience: 'employer',
    priceEtb: 3900,
    durationDays: 30,
    description: 'For growing enterprises, banks, and HR teams hiring across Ethiopia.',
    features: [
      'Up to 25 active job postings per month',
      '3 Featured job placement credits included',
      'Verified employer trust badge priority review',
      'Detailed recruitment funnel & conversion analytics',
    ],
    jobPostLimit: 25,
    featuredCredits: 3,
    active: true,
  },
];

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

// ---------------- Platform Settings & Plans ----------------
export async function fetchPlatformSettings(): Promise<PlatformSettings> {
  const path = 'platform_settings/global';
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'global'));
    if (snap.exists()) {
      return snap.data() as PlatformSettings;
    }
    return DEFAULT_PLATFORM_SETTINGS;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlatformSettings(settings: Omit<PlatformSettings, 'updatedAt'>): Promise<void> {
  const path = 'platform_settings/global';
  try {
    await setDoc(doc(db, 'platform_settings', 'global'), {
      ...stripUndefined(settings),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchPlans(): Promise<SubscriptionPlan[]> {
  const path = 'plans';
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    if (snap.empty) return DEFAULT_PLANS;
    return snap.docs.map((d) => d.data() as SubscriptionPlan);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertPlan(plan: Omit<SubscriptionPlan, 'updatedAt'>): Promise<void> {
  const path = `plans/${plan.id}`;
  try {
    await setDoc(doc(db, 'plans', plan.id), {
      ...stripUndefined(plan),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------- Users ----------------
export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createUserProfile(profile: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `users/${profile.uid}`;
  try {
    await setDoc(doc(db, 'users', profile.uid), {
      ...stripUndefined(profile),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(uid: string, patch: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, path), orderBy('createdAt', 'desc'), limit(200)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------- Companies & Verifications ----------------
export async function fetchCompanies(): Promise<Company[]> {
  const path = 'companies';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as Company);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEmployerCompanies(ownerId: string): Promise<Company[]> {
  const path = 'companies';
  try {
    const snap = await getDocs(query(collection(db, path), where('ownerId', '==', ownerId), limit(20)));
    return snap.docs.map((d) => d.data() as Company);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertCompany(company: Omit<Company, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void> {
  const path = `companies/${company.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'companies', company.id), {
        ...stripUndefined(company),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, ownerId: _ownerId, verificationNote: _vn, jobLimit: _jl, isPremiumEmployer: _pe, ...editable } = company;
      await updateDoc(doc(db, 'companies', company.id), {
        ...stripUndefined(editable),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function adminUpdateCompany(companyId: string, patch: Partial<Company>): Promise<void> {
  const path = `companies/${companyId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitCompanyVerification(
  verification: Omit<CompanyVerification, 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const path = `company_verifications/${verification.companyId}`;
  try {
    const existing = await getDoc(doc(db, 'company_verifications', verification.companyId));
    if (existing.exists()) {
      await updateDoc(doc(db, 'company_verifications', verification.companyId), {
        tinNumber: verification.tinNumber,
        licenseRef: verification.licenseRef,
        contactPerson: verification.contactPerson || '',
        contactPhone: verification.contactPhone || '',
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'company_verifications', verification.companyId), {
        ...stripUndefined(verification),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchAllCompanyVerifications(): Promise<CompanyVerification[]> {
  const path = 'company_verifications';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as CompanyVerification);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateCompanyVerification(
  companyId: string,
  status: 'verified' | 'rejected',
  reviewerNote: string,
): Promise<void> {
  const path = `company_verifications/${companyId}`;
  try {
    const snap = await getDoc(doc(db, 'company_verifications', companyId));
    if (snap.exists()) {
      await updateDoc(doc(db, 'company_verifications', companyId), {
        status,
        reviewerNote,
        updatedAt: serverTimestamp(),
      });
    }
    await updateDoc(doc(db, 'companies', companyId), {
      verificationStatus: status,
      verificationNote: reviewerNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- Jobs ----------------
export async function fetchApprovedJobs(): Promise<JobListing[]> {
  const path = 'jobs';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('status', '==', 'approved'), limit(150)),
    );
    return snap.docs.map((d) => d.data() as JobListing);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEmployerJobs(employerId: string): Promise<JobListing[]> {
  const path = 'jobs';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('employerId', '==', employerId), limit(100)),
    );
    return snap.docs.map((d) => d.data() as JobListing);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllJobsAdmin(): Promise<JobListing[]> {
  const path = 'jobs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs.map((d) => d.data() as JobListing);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchJobById(jobId: string): Promise<JobListing | null> {
  const path = `jobs/${jobId}`;
  try {
    const snap = await getDoc(doc(db, 'jobs', jobId));
    return snap.exists() ? (snap.data() as JobListing) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createJobListing(job: Omit<JobListing, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `jobs/${job.id}`;
  try {
    await setDoc(doc(db, 'jobs', job.id), {
      ...stripUndefined(job),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateJobListing(jobId: string, patch: Partial<JobListing>): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await updateDoc(doc(db, 'jobs', jobId), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteJobListing(jobId: string): Promise<void> {
  const path = `jobs/${jobId}`;
  try {
    await deleteDoc(doc(db, 'jobs', jobId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- Applications ----------------
export async function submitJobApplication(
  appData: Omit<JobApplication, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const deterministicId = `${appData.jobId}_${appData.applicantId}`;
  const path = `applications/${deterministicId}`;
  try {
    const existing = await getDoc(doc(db, 'applications', deterministicId));
    if (existing.exists()) {
      throw new Error('You have already applied to this job.');
    }
    await setDoc(doc(db, 'applications', deterministicId), {
      ...stripUndefined(appData),
      id: deterministicId,
      status: 'Submitted',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return deterministicId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('already applied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchApplicantApplications(applicantId: string): Promise<JobApplication[]> {
  const path = 'applications';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('applicantId', '==', applicantId), limit(150)),
    );
    return snap.docs.map((d) => d.data() as JobApplication);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchEmployerApplications(employerId: string): Promise<JobApplication[]> {
  const path = 'applications';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('employerId', '==', employerId), limit(250)),
    );
    return snap.docs.map((d) => d.data() as JobApplication);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllApplicationsAdmin(): Promise<JobApplication[]> {
  const path = 'applications';
  try {
    const snap = await getDocs(query(collection(db, path), limit(250)));
    return snap.docs.map((d) => d.data() as JobApplication);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function withdrawApplication(applicationId: string): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      status: 'Withdrawn',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function employerUpdateApplication(
  applicationId: string,
  patch: { status: ApplicationStatus; employerNotes?: string; interviewDate?: string },
): Promise<void> {
  const path = `applications/${applicationId}`;
  try {
    await updateDoc(doc(db, 'applications', applicationId), {
      ...stripUndefined(patch),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- CVs ----------------
export async function fetchUserCVs(userId: string): Promise<CandidateCV[]> {
  const path = 'cvs';
  try {
    const snap = await getDocs(query(collection(db, path), where('userId', '==', userId), limit(30)));
    return snap.docs.map((d) => d.data() as CandidateCV);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCandidateCV(cv: Omit<CandidateCV, 'createdAt' | 'updatedAt'>, isNew: boolean): Promise<void> {
  const path = `cvs/${cv.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'cvs', cv.id), {
        ...stripUndefined(cv),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, userId: _uid, ...editable } = cv;
      await updateDoc(doc(db, 'cvs', cv.id), {
        ...stripUndefined(editable),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCandidateCV(cvId: string): Promise<void> {
  const path = `cvs/${cvId}`;
  try {
    await deleteDoc(doc(db, 'cvs', cvId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- Saved Jobs & External Tracker ----------------
export async function fetchSavedJobs(userId: string): Promise<SavedJob[]> {
  const path = 'saved_jobs';
  try {
    const snap = await getDocs(query(collection(db, path), where('userId', '==', userId), limit(100)));
    return snap.docs.map((d) => d.data() as SavedJob);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleSaveJob(userId: string, job: JobListing, currentlySaved: boolean): Promise<boolean> {
  const savedId = `${userId}_${job.id}`;
  const path = `saved_jobs/${savedId}`;
  try {
    if (currentlySaved) {
      await deleteDoc(doc(db, 'saved_jobs', savedId));
      return false;
    } else {
      await setDoc(doc(db, 'saved_jobs', savedId), {
        id: savedId,
        userId,
        jobId: job.id,
        jobTitle: job.title,
        companyName: job.companyName,
        city: job.city,
        deadline: job.deadline,
        createdAt: serverTimestamp(),
      });
      return true;
    }
  } catch (error) {
    handleFirestoreError(error, currentlySaved ? OperationType.DELETE : OperationType.CREATE, path);
  }
}

export async function fetchTrackedApplications(userId: string): Promise<TrackedApplication[]> {
  const path = 'tracked_applications';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', userId), limit(100)),
    );
    return snap.docs.map((d) => d.data() as TrackedApplication);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertTrackedApplication(
  item: Omit<TrackedApplication, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `tracked_applications/${item.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'tracked_applications', item.id), {
        ...stripUndefined(item),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { id: _id, userId: _uid, source: _src, ...editable } = item;
      await updateDoc(doc(db, 'tracked_applications', item.id), {
        ...stripUndefined(editable),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTrackedApplication(trackId: string): Promise<void> {
  const path = `tracked_applications/${trackId}`;
  try {
    await deleteDoc(doc(db, 'tracked_applications', trackId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------- Notifications & Telegram Alerts ----------------
export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  const path = 'notifications';
  try {
    const snap = await getDocs(
      query(collection(db, path), where('userId', '==', userId), limit(50)),
    );
    return snap.docs.map((d) => d.data() as NotificationItem);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createNotification(
  notif: Omit<NotificationItem, 'id' | 'read' | 'createdAt'>,
): Promise<void> {
  const id = makeId('notif');
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      ...stripUndefined(notif),
      id,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTelegramAlert(userId: string): Promise<TelegramAlertConfig | null> {
  const path = `telegram_alerts/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'telegram_alerts', userId));
    return snap.exists() ? (snap.data() as TelegramAlertConfig) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveTelegramAlert(
  config: Omit<TelegramAlertConfig, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `telegram_alerts/${config.userId}`;
  try {
    if (isNew) {
      await setDoc(doc(db, 'telegram_alerts', config.userId), {
        ...stripUndefined(config),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const { userId: _uid, ...editable } = config;
      await updateDoc(doc(db, 'telegram_alerts', config.userId), {
        ...stripUndefined(editable),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchAllTelegramAlertsAdmin(): Promise<TelegramAlertConfig[]> {
  const path = 'telegram_alerts';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as TelegramAlertConfig);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------- Payments & CV Reviews ----------------
export async function submitPayment(payment: Omit<PaymentRecord, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `payments/${payment.id}`;
  try {
    await setDoc(doc(db, 'payments', payment.id), {
      ...stripUndefined(payment),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserPayments(userId: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const snap = await getDocs(query(collection(db, path), where('userId', '==', userId), limit(50)));
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllPaymentsAdmin(): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminReviewPayment(
  payment: PaymentRecord,
  status: 'approved' | 'rejected',
  reviewerId: string,
  reviewNote: string,
): Promise<void> {
  const path = `payments/${payment.id}`;
  try {
    await updateDoc(doc(db, 'payments', payment.id), {
      status,
      reviewedBy: reviewerId,
      reviewNote,
      updatedAt: serverTimestamp(),
    });

    if (status === 'approved') {
      if (payment.targetType === 'subscription') {
        const exp = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
        await updateDoc(doc(db, 'users', payment.userId), {
          isPremium: true,
          premiumPlanId: payment.planId,
          premiumExpiresAt: exp,
          updatedAt: serverTimestamp(),
        });
        if (payment.targetId) {
          // targetId may be companyId for employer plans
          const compSnap = await getDoc(doc(db, 'companies', payment.targetId));
          if (compSnap.exists()) {
            await updateDoc(doc(db, 'companies', payment.targetId), {
              isPremiumEmployer: true,
              jobLimit: 25,
              updatedAt: serverTimestamp(),
            });
          }
        }
      } else if (payment.targetType === 'featured_job' && payment.targetId) {
        await updateDoc(doc(db, 'jobs', payment.targetId), {
          isFeatured: true,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitCvReviewRequest(reqData: Omit<CvReviewRequest, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `cv_review_requests/${reqData.id}`;
  try {
    await setDoc(doc(db, 'cv_review_requests', reqData.id), {
      ...stripUndefined(reqData),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserCvReviews(userId: string): Promise<CvReviewRequest[]> {
  const path = 'cv_review_requests';
  try {
    const snap = await getDocs(query(collection(db, path), where('userId', '==', userId), limit(30)));
    return snap.docs.map((d) => d.data() as CvReviewRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllCvReviewsAdmin(): Promise<CvReviewRequest[]> {
  const path = 'cv_review_requests';
  try {
    const snap = await getDocs(query(collection(db, path), limit(150)));
    return snap.docs.map((d) => d.data() as CvReviewRequest);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateCvReview(
  id: string,
  status: 'pending' | 'in_review' | 'completed',
  reviewerFeedback: string,
): Promise<void> {
  const path = `cv_review_requests/${id}`;
  try {
    await updateDoc(doc(db, 'cv_review_requests', id), {
      status,
      reviewerFeedback,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- Anti-Scam Reports ----------------
export async function submitJobReport(report: Omit<JobReport, 'createdAt' | 'updatedAt'>): Promise<void> {
  const path = `reports/${report.id}`;
  try {
    await setDoc(doc(db, 'reports', report.id), {
      ...stripUndefined(report),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllReportsAdmin(): Promise<JobReport[]> {
  const path = 'reports';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as JobReport);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminResolveReport(
  reportId: string,
  status: 'resolved' | 'dismissed',
  resolutionNote: string,
): Promise<void> {
  const path = `reports/${reportId}`;
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      resolutionNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------- Audit Logs & Contact Messages ----------------
export async function writeAuditLog(log: Omit<AuditLog, 'id' | 'createdAt'>): Promise<void> {
  const id = makeId('audit');
  const path = `audit_logs/${id}`;
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      ...stripUndefined(log),
      id,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAuditLogs(): Promise<AuditLog[]> {
  const path = 'audit_logs';
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    return snap.docs.map((d) => d.data() as AuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitContactMessage(msg: Omit<ContactMessage, 'id' | 'status' | 'createdAt'>): Promise<void> {
  const id = makeId('contact');
  const path = `contact_messages/${id}`;
  try {
    await setDoc(doc(db, 'contact_messages', id), {
      ...stripUndefined(msg),
      id,
      status: 'new',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------------- Admin Initial Platform Seed ----------------
export async function seedInitialCatalog(adminUid: string, adminEmail: string): Promise<void> {
  await savePlatformSettings(DEFAULT_PLATFORM_SETTINGS);
  for (const plan of DEFAULT_PLANS) {
    await upsertPlan(plan);
  }

  const companies: Array<Omit<Company, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'comp_ethiocloud',
      ownerId: adminUid,
      name: 'EthioCloud Systems PLC',
      industry: 'Software & Cloud Infrastructure',
      city: 'Addis Ababa',
      website: 'https://ethiocloud.example.et',
      description:
        'Enterprise cloud engineering, fintech APIs, and digital public infrastructure teams headquartered in Bole, Addis Ababa.',
      logoInitials: 'EC',
      logoColor: '#1E40AF',
      verificationStatus: 'verified',
      verificationNote: 'Verified TIN & Ministry of Innovation license',
      jobLimit: 25,
      isPremiumEmployer: true,
    },
    {
      id: 'comp_abyssinia_fin',
      ownerId: adminUid,
      name: 'Abyssinia Digital Finance',
      industry: 'Banking & Financial Services',
      city: 'Addis Ababa',
      website: 'https://abyssiniafin.example.et',
      description:
        'Modern digital banking, mobile wallet settlement, and SME credit underwriting institution serving Ethiopia.',
      logoInitials: 'AD',
      logoColor: '#0F172A',
      verificationStatus: 'verified',
      verificationNote: 'Verified NBE licensed financial institution',
      jobLimit: 20,
      isPremiumEmployer: true,
    },
    {
      id: 'comp_rift_health',
      ownerId: adminUid,
      name: 'Rift Valley Health Network',
      industry: 'Healthcare & NGO',
      city: 'Hawassa',
      website: 'https://riftvalleyhealth.example.org',
      description:
        'Non-profit public health and diagnostic logistics network operating clinics across Sidama, Oromia, and SNNPR.',
      logoInitials: 'RV',
      logoColor: '#047857',
      verificationStatus: 'verified',
      verificationNote: 'Verified Civil Society Organization registration',
      jobLimit: 15,
      isPremiumEmployer: false,
    },
    {
      id: 'comp_adama_eng',
      ownerId: adminUid,
      name: 'Adama Precision Engineering',
      industry: 'Industrial & Civil Engineering',
      city: 'Adama',
      website: 'https://adamaeng.example.et',
      description:
        'Renewable energy substations, industrial park civil works, and electromechanical installation contractor.',
      logoInitials: 'AP',
      logoColor: '#B45309',
      verificationStatus: 'verified',
      verificationNote: 'Verified Grade-1 Engineering Contractor',
      jobLimit: 10,
      isPremiumEmployer: false,
    },
  ];

  for (const c of companies) {
    await setDoc(doc(db, 'companies', c.id), {
      ...c,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const jobs: Array<Omit<JobListing, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'job_senior_fullstack_et',
      companyId: 'comp_ethiocloud',
      employerId: adminUid,
      companyName: 'EthioCloud Systems PLC',
      companyVerified: true,
      title: 'Senior Full-Stack Software Engineer (TypeScript & Node.js)',
      description:
        'Join our core platform engineering group in Bole, Addis Ababa to architect high-reliability payment and government digital service portals used nationwide.',
      responsibilities:
        'Design resilient TypeScript APIs, mentor junior engineers, optimize PostgreSQL and distributed cache throughput, and lead code reviews.',
      requirements:
        'BSc in Computer Science or Software Engineering; 4+ years production TypeScript/React/Node.js experience; strong SQL and API security fundamentals.',
      qualifications: 'BSc in Computer Science, Software Engineering, or related quantitative field.',
      category: 'Software Engineering',
      experienceLevel: 'Mid-Level (3-5 yrs)',
      educationLevel: 'Bachelor Degree (BSc / BA)',
      employmentType: 'Full-time',
      workMode: 'hybrid',
      city: 'Addis Ababa',
      salaryMin: 65000,
      salaryMax: 95000,
      salaryCurrency: 'ETB',
      vacancies: 2,
      skills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'REST APIs'],
      applicationMethod: 'platform',
      questions: ['Describe a production performance bottleneck you resolved.', 'What is your current notice period?'],
      deadline: '2026-12-30',
      status: 'approved',
      isFeatured: true,
      reportCount: 0,
      suspiciousFlag: false,
    },
    {
      id: 'job_credit_analyst_addis',
      companyId: 'comp_abyssinia_fin',
      employerId: adminUid,
      companyName: 'Abyssinia Digital Finance',
      companyVerified: true,
      title: 'SME Credit & Financial Risk Analyst',
      description:
        'Evaluate commercial and agricultural SME loan portfolios, build cash-flow scoring models, and support branch underwriting teams across Addis Ababa.',
      responsibilities:
        'Analyze financial statements, prepare credit committee memos, monitor portfolio PAR metrics, and collaborate with risk compliance.',
      requirements:
        'BA/BSc in Accounting, Finance, or Economics; 2+ years in Ethiopian banking credit analysis; advanced Excel and IFRS knowledge.',
      qualifications: 'BA in Accounting & Finance or Economics. ACCA progress is a plus.',
      category: 'Accounting and Finance',
      experienceLevel: 'Junior (1-3 yrs)',
      educationLevel: 'Bachelor Degree (BSc / BA)',
      employmentType: 'Full-time',
      workMode: 'onsite',
      city: 'Addis Ababa',
      salaryMin: 32000,
      salaryMax: 48000,
      salaryCurrency: 'ETB',
      vacancies: 3,
      skills: ['Financial Modeling', 'IFRS', 'Credit Risk', 'Excel', 'Amharic & English'],
      applicationMethod: 'platform',
      questions: ['Have you prepared IFRS-compliant financial statements?'],
      deadline: '2026-12-28',
      status: 'approved',
      isFeatured: true,
      reportCount: 0,
      suspiciousFlag: false,
    },
    {
      id: 'job_public_health_hawassa',
      companyId: 'comp_rift_health',
      employerId: adminUid,
      companyName: 'Rift Valley Health Network',
      companyVerified: true,
      title: 'Public Health Program Officer (Maternal & Primary Care)',
      description:
        'Coordinate field clinic quality audits, cold-chain supply tracking, and regional health bureau reporting across Hawassa and surrounding woredas.',
      responsibilities:
        'Lead monthly M&E clinic visits, train community health coordinators, and compile donor compliance impact reports.',
      requirements:
        'MPH or BSc in Public Health / Nursing; 3+ years NGO field program delivery in Ethiopia; fluency in English, Amharic, or Sidamu Afoo.',
      qualifications: 'BSc in Public Health (MPH preferred).',
      category: 'Government and NGO',
      experienceLevel: 'Mid-Level (3-5 yrs)',
      educationLevel: 'Master Degree (MSc / MA / MBA)',
      employmentType: 'Full-time',
      workMode: 'onsite',
      city: 'Hawassa',
      salaryMin: 42000,
      salaryMax: 58000,
      salaryCurrency: 'ETB',
      vacancies: 1,
      skills: ['Monitoring & Evaluation', 'Public Health', 'DHIS2', 'Donor Reporting'],
      applicationMethod: 'platform',
      questions: ['Summarize your experience working with Regional Health Bureaus.'],
      deadline: '2027-01-12',
      status: 'approved',
      isFeatured: false,
      reportCount: 0,
      suspiciousFlag: false,
    },
    {
      id: 'job_grad_trainee_it',
      companyId: 'comp_ethiocloud',
      employerId: adminUid,
      companyName: 'EthioCloud Systems PLC',
      companyVerified: true,
      title: 'Graduate Trainee — Cloud Support & QA Engineering',
      description:
        'Structured 12-month rotational graduate program for 2025/2026 Ethiopian university graduates eager to launch careers in cloud operations and automated QA.',
      responsibilities:
        'Shadow DevOps engineers, write automated end-to-end test suites, triage client support tickets, and document incident playbooks.',
      requirements:
        'Recent BSc graduate in CS, IT, or Electrical Engineering (CGPA 3.0+); strong problem solving and Linux/Git basics.',
      qualifications: 'Fresh graduate from an accredited Ethiopian or international university.',
      category: 'Graduate Trainee',
      experienceLevel: 'Fresh Graduate (0-1 yrs)',
      educationLevel: 'Bachelor Degree (BSc / BA)',
      employmentType: 'Graduate Trainee',
      workMode: 'onsite',
      city: 'Addis Ababa',
      salaryMin: 18000,
      salaryMax: 22000,
      salaryCurrency: 'ETB',
      vacancies: 6,
      skills: ['Linux', 'Git', 'Testing', 'Python', 'SQL'],
      applicationMethod: 'platform',
      questions: ['Share one university or personal software project you built.'],
      deadline: '2027-01-20',
      status: 'approved',
      isFeatured: false,
      reportCount: 0,
      suspiciousFlag: false,
    },
    {
      id: 'job_electrical_adama',
      companyId: 'comp_adama_eng',
      employerId: adminUid,
      companyName: 'Adama Precision Engineering',
      companyVerified: true,
      title: 'Site Electrical & Solar Substation Engineer',
      description:
        'Oversee installation, commissioning, and safety testing of medium-voltage switchgear and solar hybrid microgrids in Adama Industrial Corridor.',
      responsibilities:
        'Supervise site technicians, verify AutoCAD electrical schematics, conduct load testing, and ensure ISO safety compliance.',
      requirements:
        'BSc in Electrical Power Engineering; 3+ years site supervision; familiarity with Ethiopian Electric Utility (EEU) standards.',
      qualifications: 'BSc in Electrical & Computer Engineering (Power stream).',
      category: 'Engineering',
      experienceLevel: 'Mid-Level (3-5 yrs)',
      educationLevel: 'Bachelor Degree (BSc / BA)',
      employmentType: 'Full-time',
      workMode: 'onsite',
      city: 'Adama',
      salaryMin: 38000,
      salaryMax: 52000,
      salaryCurrency: 'ETB',
      vacancies: 2,
      skills: ['AutoCAD Electrical', 'Power Systems', 'Solar PV', 'Site Supervision'],
      applicationMethod: 'platform',
      questions: ['Do you hold a valid Ethiopian engineering practicing license?'],
      deadline: '2027-01-15',
      status: 'approved',
      isFeatured: false,
      reportCount: 0,
      suspiciousFlag: false,
    },
    {
      id: 'job_remote_data_bahirdar',
      companyId: 'comp_abyssinia_fin',
      employerId: adminUid,
      companyName: 'Abyssinia Digital Finance',
      companyVerified: true,
      title: 'Data & BI Reporting Specialist (Remote Ethiopia)',
      description:
        'Build automated executive dashboards, fraud anomaly alerts, and merchant settlement metrics for our nationwide digital payments network.',
      responsibilities:
        'Write optimized SQL analytics queries, maintain Metabase/PowerBI dashboards, and partner with product managers.',
      requirements:
        '2+ years data analytics experience; fluent SQL, Python/Pandas, and BI visualization.',
      qualifications: 'BSc in Statistics, Computer Science, Information Systems, or Economics.',
      category: 'Information Technology',
      experienceLevel: 'Junior (1-3 yrs)',
      educationLevel: 'Bachelor Degree (BSc / BA)',
      employmentType: 'Full-time',
      workMode: 'remote',
      city: 'Remote (Ethiopia)',
      salaryMin: 40000,
      salaryMax: 60000,
      salaryCurrency: 'ETB',
      vacancies: 1,
      skills: ['SQL', 'Power BI', 'Python', 'Data Modeling'],
      applicationMethod: 'platform',
      questions: ['Describe a dashboard you built that changed an operational decision.'],
      deadline: '2027-01-25',
      status: 'approved',
      isFeatured: false,
      reportCount: 0,
      suspiciousFlag: false,
    },
  ];

  for (const job of jobs) {
    await setDoc(doc(db, 'jobs', job.id), {
      ...job,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  await writeAuditLog({
    actorId: adminUid,
    actorEmail: adminEmail,
    action: 'SEED_PLATFORM_CATALOG',
    entityType: 'system',
    entityId: 'global',
    details: 'Initialized Ethiopian job catalog, verified companies, ETB plans, and platform settings.',
  });
}
