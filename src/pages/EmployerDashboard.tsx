import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Download,
  Plus,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import type {
  ApplicationStatus,
  Company,
  JobApplication,
  JobListing,
  PlatformSettings,
} from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  APPLICATION_STATUSES,
  EDUCATION_LEVELS,
  EMPLOYMENT_TYPES,
  ETHIOPIAN_CITIES,
  EXPERIENCE_LEVELS,
  JOB_CATEGORIES,
  detectSuspiciousListing,
  formatEtb,
  generatePaymentReference,
} from '../lib/validation.ts';
import {
  createJobListing,
  createNotification,
  deleteJobListing,
  employerUpdateApplication,
  fetchEmployerApplications,
  fetchEmployerCompanies,
  fetchEmployerJobs,
  makeId,
  submitCompanyVerification,
  submitPayment,
  updateJobListing,
  upsertCompany,
} from '../lib/firestore-service.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface EmployerDashboardProps {
  settings: PlatformSettings;
  onRefreshPublicJobs: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function EmployerDashboard({
  settings,
  onRefreshPublicJobs,
  onNavigate,
}: EmployerDashboardProps) {
  const { user, profile, logout } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'overview' | 'company' | 'jobs' | 'applicants'>('overview');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [loading, setLoading] = useState(true);

  // Company form
  const [compName, setCompName] = useState('');
  const [compIndustry, setCompIndustry] = useState('Technology & Software');
  const [compCity, setCompCity] = useState<string>('Addis Ababa');
  const [compWebsite, setCompWebsite] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [tinNumber, setTinNumber] = useState('');
  const [licenseRef, setLicenseRef] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [savingComp, setSavingComp] = useState(false);

  // Job form modal
  const [showJobModal, setShowJobModal] = useState(false);
  const [jobTitle, setJobTitle] = useState('');
  const [jobCategory, setJobCategory] = useState<string>('Software Engineering');
  const [jobExp, setJobExp] = useState<string>('Junior (1-3 yrs)');
  const [jobEdu, setJobEdu] = useState<string>('Bachelor Degree (BSc / BA)');
  const [jobType, setJobType] = useState<string>('Full-time');
  const [jobMode, setJobMode] = useState<'onsite' | 'hybrid' | 'remote'>('onsite');
  const [jobCity, setJobCity] = useState<string>('Addis Ababa');
  const [salaryMin, setSalaryMin] = useState('');
  const [salaryMax, setSalaryMax] = useState('');
  const [vacancies, setVacancies] = useState('1');
  const [skillsText, setSkillsText] = useState('');
  const [appMethod, setAppMethod] = useState<'platform' | 'external'>('platform');
  const [externalUrl, setExternalUrl] = useState('');
  const [questionsText, setQuestionsText] = useState('');
  const [deadline, setDeadline] = useState('2027-01-30');
  const [jobDesc, setJobDesc] = useState('');
  const [jobResp, setJobResp] = useState('');
  const [jobReq, setJobReq] = useState('');
  const [postingJob, setPostingJob] = useState(false);

  // Applicants filter & review
  const [appFilterJob, setAppFilterJob] = useState('');
  const [appFilterStatus, setAppFilterStatus] = useState('');
  const [selectedApp, setSelectedApp] = useState<JobApplication | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ApplicationStatus>('Under Review');
  const [reviewNotes, setReviewNotes] = useState('');
  const [interviewDate, setInterviewDate] = useState('');

  // Featured job payment modal
  const [featureJob, setFeatureJob] = useState<JobListing | null>(null);
  const [featProvider, setFeatProvider] = useState<'telebirr' | 'cbe_birr'>('telebirr');
  const [featRef, setFeatRef] = useState('');
  const [featTxId, setFeatTxId] = useState('');

  const loadEmployerData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [comps, empJobs, empApps] = await Promise.all([
        fetchEmployerCompanies(user.uid),
        fetchEmployerJobs(user.uid),
        fetchEmployerApplications(user.uid),
      ]);
      setCompanies(comps);
      setJobs(empJobs);
      setApplications(empApps);
      if (comps[0]) {
        setCompName(comps[0].name);
        setCompIndustry(comps[0].industry);
        setCompCity(comps[0].city);
        setCompWebsite(comps[0].website || '');
        setCompDesc(comps[0].description);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadEmployerData();
  }, [user?.uid]);

  const primaryCompany = companies[0];

  const stats = useMemo(() => {
    const active = jobs.filter((j) => j.status === 'approved').length;
    const pending = jobs.filter((j) => j.status === 'pending').length;
    const shortlisted = applications.filter((a) => a.status === 'Shortlisted' || a.status === 'Interview').length;
    const hired = applications.filter((a) => a.status === 'Hired').length;
    return { active, pending, totalApps: applications.length, shortlisted, hired };
  }, [jobs, applications]);

  const filteredApps = useMemo(() => {
    return applications.filter((a) => {
      if (appFilterJob && a.jobId !== appFilterJob) return false;
      if (appFilterStatus && a.status !== appFilterStatus) return false;
      return true;
    });
  }, [applications, appFilterJob, appFilterStatus]);

  if (!user || !profile) return null;

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingComp(true);
    try {
      const isNew = !primaryCompany;
      const compId = primaryCompany?.id || makeId('comp');
      const initials = compName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('') || 'ET';

      await upsertCompany(
        {
          id: compId,
          ownerId: user.uid,
          name: compName.trim(),
          industry: compIndustry.trim(),
          city: compCity,
          website: compWebsite.trim(),
          description: compDesc.trim(),
          logoInitials: initials,
          logoColor: '#1E40AF',
          verificationStatus:
            primaryCompany?.verificationStatus === 'verified'
              ? 'verified'
              : tinNumber.trim() && licenseRef.trim()
                ? 'pending'
                : 'unverified',
          jobLimit: primaryCompany?.jobLimit ?? settings.freeJobLimit,
          isPremiumEmployer: primaryCompany?.isPremiumEmployer ?? false,
        },
        isNew,
      );

      if (tinNumber.trim() && licenseRef.trim()) {
        await submitCompanyVerification({
          companyId: compId,
          ownerId: user.uid,
          tinNumber: tinNumber.trim(),
          licenseRef: licenseRef.trim(),
          contactPerson: profile.fullName,
          contactPhone: contactPhone.trim() || profile.phone || '',
          status: 'pending',
        });
      }

      await loadEmployerData();
      showToast('Company profile & verification details saved', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save company', 'error');
    } finally {
      setSavingComp(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primaryCompany) {
      showToast('Create your company profile first before posting jobs', 'error');
      setTab('company');
      return;
    }
    const activeOrPendingCount = jobs.filter((j) => j.status === 'approved' || j.status === 'pending').length;
    if (activeOrPendingCount >= primaryCompany.jobLimit) {
      showToast(`Posting limit reached (${primaryCompany.jobLimit} active/pending jobs). Upgrade your Employer Plan in Pricing.`, 'error');
      return;
    }

    setPostingJob(true);
    try {
      const scamCheck = detectSuspiciousListing({
        title: jobTitle,
        description: jobDesc,
        requirements: jobReq,
        externalUrl,
      });

      await createJobListing({
        id: makeId('job'),
        companyId: primaryCompany.id,
        employerId: user.uid,
        companyName: primaryCompany.name,
        companyVerified: primaryCompany.verificationStatus === 'verified',
        title: jobTitle.trim(),
        description: jobDesc.trim(),
        responsibilities: jobResp.trim(),
        requirements: jobReq.trim(),
        category: jobCategory,
        experienceLevel: jobExp,
        educationLevel: jobEdu,
        employmentType: jobType,
        workMode: jobMode,
        city: jobCity,
        salaryMin: salaryMin ? Number(salaryMin) : undefined,
        salaryMax: salaryMax ? Number(salaryMax) : undefined,
        salaryCurrency: 'ETB',
        vacancies: Math.max(1, Number(vacancies) || 1),
        skills: skillsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        applicationMethod: appMethod,
        externalUrl: appMethod === 'external' ? externalUrl.trim() : undefined,
        questions: questionsText
          .split('\n')
          .map((q) => q.trim())
          .filter(Boolean),
        deadline,
        status: 'pending',
        isFeatured: false,
        reportCount: 0,
        suspiciousFlag: scamCheck.suspiciousFlag,
        suspiciousReason: scamCheck.suspiciousReason || undefined,
      });

      showToast(
        'Job submitted for moderation approval',
        'success',
        scamCheck.suspiciousFlag
          ? 'Note: Automated screening flagged review items for admin verification.'
          : 'Administrators review new postings promptly.',
      );
      setShowJobModal(false);
      setJobTitle('');
      setJobDesc('');
      setJobResp('');
      setJobReq('');
      await loadEmployerData();
      await onRefreshPublicJobs();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to post job', 'error');
    } finally {
      setPostingJob(false);
    }
  };

  const handleUpdateApplicant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedApp) return;
    try {
      await employerUpdateApplication(selectedApp.id, {
        status: reviewStatus,
        employerNotes: reviewNotes.trim(),
        interviewDate: interviewDate.trim(),
      });
      await createNotification({
        userId: selectedApp.applicantId,
        senderId: user.uid,
        title: `Application Update: ${selectedApp.jobTitle}`,
        message: `${selectedApp.companyName} updated your application status to "${reviewStatus}".`,
        type: 'application',
      });
      showToast('Applicant status updated and candidate notified', 'success');
      setSelectedApp(null);
      await loadEmployerData();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update applicant', 'error');
    }
  };

  const handleSubmitFeaturePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!featureJob) return;
    try {
      await submitPayment({
        id: makeId('pay'),
        userId: user.uid,
        userEmail: profile.email,
        userName: profile.fullName,
        planId: 'featured_job_boost',
        planName: `Featured Listing: ${featureJob.title}`,
        targetType: 'featured_job',
        targetId: featureJob.id,
        amountEtb: settings.featuredPriceEtb,
        provider: featProvider,
        referenceCode: featRef,
        transactionId: featTxId.trim(),
        proofNote: `Company: ${featureJob.companyName}`,
        status: 'pending',
      });
      showToast('Featured listing payment submitted for admin verification', 'success');
      setFeatureJob(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Payment submission failed', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employer Recruitment Hub</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {primaryCompany ? primaryCompany.name : 'Set up your organization profile to start hiring'}
            {primaryCompany?.verificationStatus === 'verified' && ' · Verified Employer'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowJobModal(true)}
            className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Submit New Job</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pricing')}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Employer Plans
          </button>
          <button
            type="button"
            onClick={() => logout()}
            className="px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg w-fit">
        {[
          { id: 'overview', label: 'Analytics' },
          { id: 'company', label: 'Company & Verification' },
          { id: 'jobs', label: `Job Listings (${jobs.length})` },
          { id: 'applicants', label: `Applicants (${applications.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-48 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.active}</p>
              <p className="text-xs text-slate-500 mt-1">Approved Active Jobs</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.pending}</p>
              <p className="text-xs text-slate-500 mt-1">Pending Moderation</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.totalApps}</p>
              <p className="text-xs text-slate-500 mt-1">Total Applicants</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{stats.shortlisted}</p>
              <p className="text-xs text-slate-500 mt-1">Shortlisted / Interview</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-emerald-700 tabular-nums">{stats.hired}</p>
              <p className="text-xs text-slate-500 mt-1">Hired Candidates</p>
            </div>
          </div>

          {!primaryCompany && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-950">
                  <p className="font-semibold">Complete your Company Profile first</p>
                  <p className="text-xs mt-0.5">
                    Add your organization details and submit your Ethiopian TIN number to earn the Verified Employer badge.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTab('company')}
                className="px-4 py-2 text-xs font-medium bg-amber-800 text-white rounded-lg shrink-0 cursor-pointer"
              >
                Setup Company
              </button>
            </div>
          )}
        </div>
      ) : tab === 'company' ? (
        <form onSubmit={handleSaveCompany} className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-800" />
              <span>Organization & Verification</span>
            </h2>
            {primaryCompany && (
              <span
                className={`text-xs font-semibold inline-flex items-center gap-1 ${
                  primaryCompany.verificationStatus === 'verified'
                    ? 'text-emerald-700'
                    : primaryCompany.verificationStatus === 'pending'
                      ? 'text-amber-700'
                      : 'text-slate-600'
                }`}
              >
                {primaryCompany.verificationStatus === 'verified' && <CheckCircle2 className="w-4 h-4" />}
                Status: {primaryCompany.verificationStatus.toUpperCase()}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Company / Organization Name</label>
              <input
                type="text"
                required
                value={compName}
                onChange={(e) => setCompName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Industry</label>
              <input
                type="text"
                required
                value={compIndustry}
                onChange={(e) => setCompIndustry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Headquarters City</label>
              <select
                value={compCity}
                onChange={(e) => setCompCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ETHIOPIAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Website (optional)</label>
              <input
                type="url"
                value={compWebsite}
                onChange={(e) => setCompWebsite(e.target.value)}
                placeholder="https://company.et"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">About Organization</label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={compDesc}
              onChange={(e) => setCompDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-blue-800" />
              <span>Private Verification Credentials (Only visible to Administrators)</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Ethiopian TIN Number"
                value={tinNumber}
                onChange={(e) => setTinNumber(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
              <input
                type="text"
                placeholder="Trade License / CSO Ref"
                value={licenseRef}
                onChange={(e) => setLicenseRef(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="tel"
                placeholder="HR Phone (+251...)"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingComp}
            className="px-5 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
          >
            {savingComp ? 'Saving...' : 'Save Company & Submit Verification'}
          </button>
        </form>
      ) : tab === 'jobs' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Job Title</th>
                <th className="py-3 px-4 font-semibold">City & Mode</th>
                <th className="py-3 px-4 font-semibold">Deadline</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Featured</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td className="py-3 px-4 font-medium text-slate-900">{j.title}</td>
                  <td className="py-3 px-4 text-slate-600">{j.city} · {j.workMode}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{j.deadline}</td>
                  <td className="py-3 px-4 capitalize font-medium">{j.status}</td>
                  <td className="py-3 px-4">
                    {j.isFeatured ? (
                      <span className="text-blue-800 font-semibold">Featured</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setFeatRef(generatePaymentReference('FEAT'));
                          setFeatTxId('');
                          setFeatureJob(j);
                        }}
                        className="text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Star className="w-3 h-3" />
                        <span>Promote ({formatEtb(settings.featuredPriceEtb)})</span>
                      </button>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-3">
                    {j.status === 'approved' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await updateJobListing(j.id, { status: 'expired' });
                          await loadEmployerData();
                          await onRefreshPublicJobs();
                        }}
                        className="text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Close
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteJobListing(j.id);
                        await loadEmployerData();
                        await onRefreshPublicJobs();
                        showToast('Job deleted', 'info');
                      }}
                      className="text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {jobs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No jobs submitted yet. Click &ldquo;Submit New Job&rdquo; above.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3 bg-white border border-slate-200 rounded-xl p-4">
            <select
              value={appFilterJob}
              onChange={(e) => setAppFilterJob(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Job Listings</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>{j.title}</option>
              ))}
            </select>
            <select
              value={appFilterStatus}
              onChange={(e) => setAppFilterStatus(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">All Statuses</option>
              {APPLICATION_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Candidate</th>
                  <th className="py-3 px-4 font-semibold">Position</th>
                  <th className="py-3 px-4 font-semibold">CV Attached</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.map((app) => (
                  <tr key={app.id}>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{app.applicantName}</p>
                      <p className="text-slate-500">{app.applicantEmail} {app.applicantPhone ? `· ${app.applicantPhone}` : ''}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{app.jobTitle}</td>
                    <td className="py-3 px-4 text-slate-600">
                      {app.uploadedCvName ? app.uploadedCvName : app.cvTitle || 'Structured CV'}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{app.status}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedApp(app);
                          setReviewStatus(app.status);
                          setReviewNotes(app.employerNotes || '');
                          setInterviewDate(app.interviewDate || '');
                        }}
                        className="px-3 py-1.5 text-xs font-medium bg-blue-800 text-white rounded-md cursor-pointer"
                      >
                        Inspect & Update
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredApps.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No applications match the selected filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Submit Job Modal */}
      {showJobModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-lg font-bold text-slate-900">Submit New Ethiopian Job Listing</h2>
              <button type="button" onClick={() => setShowJobModal(false)} className="text-xs text-slate-500 cursor-pointer">
                Close
              </button>
            </div>
            <form onSubmit={handleCreateJob} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Job Title (e.g. Senior Backend Engineer)"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={jobCategory} onChange={(e) => setJobCategory(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  {JOB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={jobExp} onChange={(e) => setJobExp(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  {EXPERIENCE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <select value={jobEdu} onChange={(e) => setJobEdu(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  {EDUCATION_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={jobCity} onChange={(e) => setJobCity(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  {ETHIOPIAN_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={jobType} onChange={(e) => setJobType(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <select value={jobMode} onChange={(e) => setJobMode(e.target.value as 'onsite' | 'hybrid' | 'remote')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="onsite">Onsite</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="remote">Remote</option>
                </select>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input type="number" placeholder="Min Salary (ETB)" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                <input type="number" placeholder="Max Salary (ETB)" value={salaryMax} onChange={(e) => setSalaryMax(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                <input type="number" min={1} placeholder="Vacancies" value={vacancies} onChange={(e) => setVacancies(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                <input type="date" required value={deadline} onChange={(e) => setDeadline(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
              </div>
              <input
                type="text"
                placeholder="Required skills (comma-separated: TypeScript, SQL, Amharic)"
                value={skillsText}
                onChange={(e) => setSkillsText(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea rows={3} required minLength={20} placeholder="Job description..." value={jobDesc} onChange={(e) => setJobDesc(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <textarea rows={2} placeholder="Key responsibilities..." value={jobResp} onChange={(e) => setJobResp(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <textarea rows={2} placeholder="Requirements & qualifications..." value={jobReq} onChange={(e) => setJobReq(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <textarea rows={2} placeholder="Optional screening questions (one per line)" value={questionsText} onChange={(e) => setQuestionsText(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select value={appMethod} onChange={(e) => setAppMethod(e.target.value as 'platform' | 'external')} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
                  <option value="platform">Apply via AddisWork</option>
                  <option value="external">External Application URL</option>
                </select>
                {appMethod === 'external' && (
                  <input type="url" required placeholder="https://careers.company.et/apply" value={externalUrl} onChange={(e) => setExternalUrl(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg" />
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowJobModal(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer">Cancel</button>
                <button type="submit" disabled={postingJob} className="px-5 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg cursor-pointer">
                  {postingJob ? 'Submitting...' : 'Submit for Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Review Applicant Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{selectedApp.applicantName}</h2>
                <p className="text-xs text-slate-600">{selectedApp.jobTitle} · {selectedApp.applicantEmail}</p>
              </div>
              <button type="button" onClick={() => setSelectedApp(null)} className="text-xs text-slate-500 cursor-pointer">Close</button>
            </div>

            {selectedApp.uploadedCvDataUrl && selectedApp.uploadedCvDataUrl.startsWith('data:application/pdf') && (
              <a
                href={selectedApp.uploadedCvDataUrl}
                download={selectedApp.uploadedCvName || 'candidate_cv.pdf'}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Uploaded PDF ({selectedApp.uploadedCvName})</span>
              </a>
            )}

            {selectedApp.cvSummaryText && (
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700 whitespace-pre-line">
                {selectedApp.cvSummaryText}
              </div>
            )}

            <div className="text-xs space-y-1">
              <p className="font-semibold text-slate-900">Cover Letter</p>
              <p className="text-slate-700 whitespace-pre-line">{selectedApp.coverLetter}</p>
            </div>

            {selectedApp.answers && selectedApp.answers.length > 0 && (
              <div className="text-xs space-y-1">
                <p className="font-semibold text-slate-900">Screening Answers</p>
                {selectedApp.answers.map((ans) => (
                  <p key={ans} className="text-slate-700">{ans}</p>
                ))}
              </div>
            )}

            <form onSubmit={handleUpdateApplicant} className="space-y-3 pt-3 border-t border-slate-200">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Pipeline Status</label>
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value as ApplicationStatus)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {['Submitted', 'Under Review', 'Shortlisted', 'Interview', 'Rejected', 'Hired'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Interview Date</label>
                  <input
                    type="date"
                    value={interviewDate}
                    onChange={(e) => setInterviewDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Private Recruitment Notes</label>
                <textarea
                  rows={2}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg cursor-pointer">
                Save & Notify Candidate
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Featured Job Checkout Modal */}
      {featureJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Promote Featured Job</h2>
            <p className="text-xs text-slate-600">{featureJob.title} · {formatEtb(settings.featuredPriceEtb)}</p>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
              <p>Reference: <span className="font-mono font-bold text-blue-800">{featRef}</span></p>
              <p>{settings.telebirrMerchant}</p>
              <p>{settings.cbeAccount}</p>
            </div>
            <form onSubmit={handleSubmitFeaturePayment} className="space-y-3">
              <select value={featProvider} onChange={(e) => setFeatProvider(e.target.value as 'telebirr' | 'cbe_birr')} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white">
                <option value="telebirr">Telebirr</option>
                <option value="cbe_birr">CBE Birr</option>
              </select>
              <input type="text" required placeholder="Transaction ID" value={featTxId} onChange={(e) => setFeatTxId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setFeatureJob(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg cursor-pointer">Submit Proof</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
