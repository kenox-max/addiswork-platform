import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Database,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  AuditLog,
  Company,
  CompanyVerification,
  CvReviewRequest,
  JobApplication,
  JobListing,
  JobReport,
  PaymentRecord,
  PlatformSettings,
  SubscriptionPlan,
  TelegramAlertConfig,
  UserProfile,
} from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { formatEtb } from '../lib/validation.ts';
import {
  adminResolveReport,
  adminReviewPayment,
  adminUpdateCompanyVerification,
  adminUpdateCvReview,
  createNotification,
  deleteJobListing,
  fetchAllApplicationsAdmin,
  fetchAllCompanyVerifications,
  fetchAllCvReviewsAdmin,
  fetchAllJobsAdmin,
  fetchAllPaymentsAdmin,
  fetchAllReportsAdmin,
  fetchAllTelegramAlertsAdmin,
  fetchAllUsers,
  fetchAuditLogs,
  fetchCompanies,
  savePlatformSettings,
  seedInitialCatalog,
  updateJobListing,
  updateUserProfile,
  upsertPlan,
  writeAuditLog,
} from '../lib/firestore-service.ts';

interface AdminDashboardProps {
  settings: PlatformSettings;
  plans: SubscriptionPlan[];
  onRefreshGlobal: () => Promise<void>;
}

export function AdminDashboard({ settings, plans, onRefreshGlobal }: AdminDashboardProps) {
  const { user, profile, isAdmin, logout } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<
    'overview' | 'verifications' | 'jobs' | 'reports' | 'payments' | 'users' | 'cv_reviews' | 'telegram_bot' | 'settings' | 'audit'
  >('overview');

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [verifications, setVerifications] = useState<CompanyVerification[]>([]);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [reports, setReports] = useState<JobReport[]>([]);
  const [cvReviews, setCvReviews] = useState<CvReviewRequest[]>([]);
  const [tgAlerts, setTgAlerts] = useState<TelegramAlertConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteJob, setConfirmDeleteJob] = useState<JobListing | null>(null);

  // Settings form state
  const [formSettings, setFormSettings] = useState<Omit<PlatformSettings, 'updatedAt'>>(settings);
  const [cvFeedbackMap, setCvFeedbackMap] = useState<Record<string, string>>({});

  // Telegram Bot control panel state
  const [tgStatus, setTgStatus] = useState<{
    configured: boolean;
    pollingEnabled?: boolean;
    pollingActive?: boolean;
    transportMode?: string;
    isPreviewHost?: boolean;
    suggestedWebhookUrl?: string | null;
    bot?: { id: number; username: string; first_name: string } | null;
    botError?: string;
    webhook?: { url: string; pending_update_count: number; last_error_message?: string } | null;
    menuButton?: { type: string; text?: string; web_app?: { url: string } } | null;
  } | null>(null);
  const [tgBusy, setTgBusy] = useState(false);
  const [miniAppUrlInput, setMiniAppUrlInput] = useState('');
  const [broadcastJobId, setBroadcastJobId] = useState('');

  useEffect(() => {
    setFormSettings(settings);
  }, [settings]);

  const loadAllAdmin = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [u, c, v, j, a, p, r, cvr, tga, logs] = await Promise.all([
        fetchAllUsers(),
        fetchCompanies(),
        fetchAllCompanyVerifications(),
        fetchAllJobsAdmin(),
        fetchAllApplicationsAdmin(),
        fetchAllPaymentsAdmin(),
        fetchAllReportsAdmin(),
        fetchAllCvReviewsAdmin(),
        fetchAllTelegramAlertsAdmin(),
        fetchAuditLogs(),
      ]);
      setUsers(u);
      setCompanies(c);
      setVerifications(v);
      setJobs(j);
      setApplications(a);
      setPayments(p);
      setReports(r);
      setCvReviews(cvr);
      setTgAlerts(tga);
      setAuditLogs(logs);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed loading admin data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadTelegramStatus = async () => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/telegram/status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = await resp.json();
        setTgStatus(data);
      }
    } catch {
      // ignore initial diagnostic error
    }
  };

  useEffect(() => {
    void loadAllAdmin();
    void loadTelegramStatus();
  }, [isAdmin]);

  const metrics = useMemo(() => {
    const seekers = users.filter((u) => u.role === 'job_seeker').length;
    const employers = users.filter((u) => u.role === 'employer').length;
    const verifiedEmployers = companies.filter((c) => c.verificationStatus === 'verified').length;
    const activeJobs = jobs.filter((j) => j.status === 'approved').length;
    const pendingJobs = jobs.filter((j) => j.status === 'pending').length;
    const expiredJobs = jobs.filter((j) => j.status === 'expired').length;
    const premiumUsers = users.filter((u) => u.isPremium).length;
    const revenueEtb = payments
      .filter((p) => p.status === 'approved')
      .reduce((sum, p) => sum + p.amountEtb, 0);
    const openReports = reports.filter((r) => r.status === 'open').length;

    return {
      totalUsers: users.length,
      seekers,
      employers,
      verifiedEmployers,
      activeJobs,
      pendingJobs,
      expiredJobs,
      totalApps: applications.length,
      premiumUsers,
      revenueEtb,
      openReports,
    };
  }, [users, companies, jobs, applications, payments, reports]);

  if (!isAdmin || !user || !profile) {
    return (
      <div className="max-w-lg mx-auto my-16 px-4 text-center space-y-3">
        <ShieldAlert className="w-8 h-8 text-red-700 mx-auto" />
        <h1 className="text-xl font-bold text-slate-900">Administrator Authorization Required</h1>
        <p className="text-sm text-slate-600">
          This workspace is restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  const handleSeedCatalog = async () => {
    setSeeding(true);
    try {
      await seedInitialCatalog(user.uid, profile.email);
      await loadAllAdmin();
      await onRefreshGlobal();
      showToast('Ethiopian starter catalog initialized in Firestore', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Seed failed', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleVerifyCompany = async (companyId: string, status: 'verified' | 'rejected') => {
    try {
      await adminUpdateCompanyVerification(
        companyId,
        status,
        status === 'verified' ? 'Verified TIN & Registration' : 'Verification declined — resubmit valid TIN',
      );
      // Sync existing jobs from this company
      const compJobs = jobs.filter((j) => j.companyId === companyId);
      for (const j of compJobs) {
        await updateJobListing(j.id, { companyVerified: status === 'verified' });
      }
      await writeAuditLog({
        actorId: user.uid,
        actorEmail: profile.email,
        action: `COMPANY_${status.toUpperCase()}`,
        entityType: 'company',
        entityId: companyId,
        details: `Updated company verification status to ${status}.`,
      });
      await loadAllAdmin();
      await onRefreshGlobal();
      showToast(`Company marked ${status}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    }
  };

  const handleModerateJob = async (job: JobListing, status: JobListing['status']) => {
    try {
      await updateJobListing(job.id, { status });
      await createNotification({
        userId: job.employerId,
        senderId: user.uid,
        title: `Job Listing ${status.toUpperCase()}: ${job.title}`,
        message: `Your listing "${job.title}" is now ${status}.`,
        type: 'job',
      });
      await writeAuditLog({
        actorId: user.uid,
        actorEmail: profile.email,
        action: `JOB_${status.toUpperCase()}`,
        entityType: 'job',
        entityId: job.id,
        details: `Moderated "${job.title}" to ${status}.`,
      });
      await loadAllAdmin();
      await onRefreshGlobal();
      showToast(`Job ${status}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Moderation failed', 'error');
    }
  };

  const handleReviewPayment = async (p: PaymentRecord, decision: 'approved' | 'rejected') => {
    try {
      await adminReviewPayment(
        p,
        decision,
        user.uid,
        decision === 'approved' ? 'Verified against Telebirr / CBE settlement' : 'Transaction ID not matched',
      );
      await createNotification({
        userId: p.userId,
        senderId: user.uid,
        title: `Payment ${decision === 'approved' ? 'Approved' : 'Rejected'}`,
        message: `Your payment (${p.referenceCode}) for ${p.planName} was ${decision}.`,
        type: 'payment',
      });
      await writeAuditLog({
        actorId: user.uid,
        actorEmail: profile.email,
        action: `PAYMENT_${decision.toUpperCase()}`,
        entityType: 'payment',
        entityId: p.id,
        details: `${decision} ${p.amountEtb} ETB (${p.provider} ${p.transactionId}) for ${p.userEmail}.`,
      });
      await loadAllAdmin();
      await onRefreshGlobal();
      showToast(`Payment ${decision}`, 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Payment review failed', 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Platform Administration Console</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Signed in as Admin ({profile.email})
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedCatalog}
            className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{seeding ? 'Initializing...' : 'Initialize Starter Catalog'}</span>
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

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
        {[
          { id: 'overview', label: 'Analytics' },
          { id: 'verifications', label: `Companies (${companies.length})` },
          { id: 'jobs', label: `Jobs (${jobs.length})` },
          { id: 'reports', label: `Reports (${metrics.openReports})` },
          { id: 'payments', label: `Payments (${payments.length})` },
          { id: 'users', label: `Users (${users.length})` },
          { id: 'cv_reviews', label: `CV Reviews (${cvReviews.length})` },
          { id: 'telegram_bot', label: 'Telegram Bot' },
          { id: 'settings', label: 'Settings & Pricing' },
          { id: 'audit', label: 'Audit Logs' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
      ) : tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
            <div className="p-4">
              <p className="text-xl font-bold text-slate-900 tabular-nums">{metrics.totalUsers}</p>
              <p className="text-xs text-slate-500 mt-0.5">Users ({metrics.seekers} seekers / {metrics.employers} emp)</p>
            </div>
            <div className="p-4">
              <p className="text-xl font-bold text-slate-900 tabular-nums">{metrics.verifiedEmployers}</p>
              <p className="text-xs text-slate-500 mt-0.5">Verified Employers</p>
            </div>
            <div className="p-4">
              <p className="text-xl font-bold text-slate-900 tabular-nums">{metrics.activeJobs}</p>
              <p className="text-xs text-slate-500 mt-0.5">Active Jobs ({metrics.pendingJobs} pending)</p>
            </div>
            <div className="p-4">
              <p className="text-xl font-bold text-slate-900 tabular-nums">{metrics.totalApps}</p>
              <p className="text-xs text-slate-500 mt-0.5">Applications</p>
            </div>
            <div className="p-4">
              <p className="text-xl font-bold text-emerald-700 font-mono tabular-nums">{formatEtb(metrics.revenueEtb)}</p>
              <p className="text-xs text-slate-500 mt-0.5">Verified Revenue</p>
            </div>
            <div className="p-4">
              <p className="text-xl font-bold text-red-700 tabular-nums">{metrics.openReports}</p>
              <p className="text-xs text-slate-500 mt-0.5">Open Scam Reports</p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-xs text-slate-600">
            <p className="font-semibold text-slate-900 text-sm">Telegram Alert Subscribers</p>
            <p className="tabular-nums">
              {tgAlerts.length} configured alert profiles · {tgAlerts.filter((t) => t.enabled).length} enabled.
            </p>
          </div>
        </div>
      ) : tab === 'verifications' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Company</th>
                <th className="py-3 px-4 font-semibold">TIN / License Ref</th>
                <th className="py-3 px-4 font-semibold">City</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {companies.map((c) => {
                const ver = verifications.find((v) => v.companyId === c.id);
                return (
                  <tr key={c.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {ver ? `TIN: ${ver.tinNumber} · Ref: ${ver.licenseRef}` : 'Not submitted'}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{c.city}</td>
                    <td className="py-3 px-4 capitalize font-medium">{c.verificationStatus}</td>
                    <td className="py-3 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => handleVerifyCompany(c.id, 'verified')}
                        className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer"
                      >
                        Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyCompany(c.id, 'rejected')}
                        className="px-2.5 py-1 border border-red-300 text-red-700 rounded cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : tab === 'jobs' ? (
        <div className="space-y-3">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Filter jobs by title or company..."
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white w-full sm:w-80"
          />
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-semibold">Title & Company</th>
                  <th className="py-3 px-4 font-semibold">Flags</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Featured</th>
                  <th className="py-3 px-4 font-semibold text-right">Moderation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {jobs
                  .filter((j) =>
                    `${j.title} ${j.companyName}`.toLowerCase().includes(searchTerm.toLowerCase()),
                  )
                  .map((j) => (
                    <tr key={j.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{j.title}</p>
                        <p className="text-slate-500">{j.companyName} · {j.city}</p>
                      </td>
                      <td className="py-3 px-4">
                        {j.suspiciousFlag ? (
                          <span className="text-red-700 font-medium">{j.suspiciousReason || 'Suspicious'}</span>
                        ) : (
                          <span className="text-slate-500">Clean</span>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize font-medium">{j.status}</td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          onClick={async () => {
                            await updateJobListing(j.id, { isFeatured: !j.isFeatured });
                            await loadAllAdmin();
                            await onRefreshGlobal();
                          }}
                          className="text-blue-800 hover:underline cursor-pointer"
                        >
                          {j.isFeatured ? 'Featured (Unpin)' : 'Set Featured'}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button type="button" onClick={() => handleModerateJob(j, 'approved')} className="text-emerald-700 hover:underline cursor-pointer">Approve</button>
                        <button type="button" onClick={() => handleModerateJob(j, 'rejected')} className="text-amber-700 hover:underline cursor-pointer">Reject</button>
                        <button type="button" onClick={() => handleModerateJob(j, 'suspended')} className="text-red-700 hover:underline cursor-pointer">Suspend</button>
                        <button type="button" onClick={() => setConfirmDeleteJob(j)} className="text-red-700 hover:underline cursor-pointer">
                          <Trash2 className="w-3.5 h-3.5 inline" />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'reports' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Reported Job</th>
                <th className="py-3 px-4 font-semibold">Reason & Details</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((r) => (
                <tr key={r.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{r.jobTitle}</p>
                    <p className="text-slate-500">{r.companyName}</p>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-red-700">{r.reason}</p>
                    <p className="text-slate-600">{r.details}</p>
                  </td>
                  <td className="py-3 px-4 capitalize font-medium">{r.status}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateJobListing(r.jobId, { status: 'suspended' });
                        await adminResolveReport(r.id, 'resolved', 'Job suspended after scam investigation');
                        await writeAuditLog({
                          actorId: user.uid,
                          actorEmail: profile.email,
                          action: 'REPORT_RESOLVED_JOB_SUSPENDED',
                          entityType: 'report',
                          entityId: r.id,
                          details: `Suspended job ${r.jobId} from report.`,
                        });
                        await loadAllAdmin();
                        await onRefreshGlobal();
                      }}
                      className="px-2.5 py-1 bg-red-700 text-white rounded cursor-pointer"
                    >
                      Suspend Job
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminResolveReport(r.id, 'dismissed', 'Reviewed and dismissed');
                        await loadAllAdmin();
                      }}
                      className="px-2.5 py-1 border border-slate-300 rounded cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'payments' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">User & Plan</th>
                <th className="py-3 px-4 font-semibold">Provider & Ref</th>
                <th className="py-3 px-4 font-semibold">Amount</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Verify</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{p.userName} ({p.userEmail})</p>
                    <p className="text-slate-500">{p.planName}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700">
                    {p.provider.toUpperCase()} · Ref: {p.referenceCode} · Tx: {p.transactionId}
                  </td>
                  <td className="py-3 px-4 font-mono font-semibold tabular-nums">{formatEtb(p.amountEtb)}</td>
                  <td className="py-3 px-4 capitalize font-medium">{p.status}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {p.status === 'pending' && (
                      <>
                        <button type="button" onClick={() => handleReviewPayment(p, 'approved')} className="px-2.5 py-1 bg-emerald-700 text-white rounded cursor-pointer">
                          Approve & Activate
                        </button>
                        <button type="button" onClick={() => handleReviewPayment(p, 'rejected')} className="px-2.5 py-1 border border-red-300 text-red-700 rounded cursor-pointer">
                          Reject
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'users' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Name & Email</th>
                <th className="py-3 px-4 font-semibold">City</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Premium</th>
                <th className="py-3 px-4 font-semibold text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.uid}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{u.fullName}</p>
                    <p className="text-slate-500">{u.email}</p>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{u.city}</td>
                  <td className="py-3 px-4 capitalize font-medium">{u.role.replace('_', ' ')}</td>
                  <td className="py-3 px-4">{u.isPremium ? 'Active' : 'Free'}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await updateUserProfile(u.uid, { isPremium: !u.isPremium });
                        await loadAllAdmin();
                        showToast('User premium status updated', 'success');
                      }}
                      className="text-blue-800 hover:underline cursor-pointer"
                    >
                      Toggle Premium
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : tab === 'cv_reviews' ? (
        <div className="space-y-4">
          {cvReviews.map((r) => (
            <div key={r.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex justify-between">
                <div>
                  <p className="font-semibold text-sm text-slate-900">{r.cvTitle}</p>
                  <p className="text-slate-500">{r.userName} ({r.userEmail}) · {r.notes}</p>
                </div>
                <span className="capitalize font-medium text-blue-800">{r.status}</span>
              </div>
              <textarea
                rows={2}
                placeholder="Write constructive Ethiopian & ATS CV feedback..."
                value={cvFeedbackMap[r.id] ?? r.reviewerFeedback ?? ''}
                onChange={(e) => setCvFeedbackMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await adminUpdateCvReview(r.id, 'completed', cvFeedbackMap[r.id] || 'Reviewed and approved.');
                    await createNotification({
                      userId: r.userId,
                      senderId: user.uid,
                      title: 'CV Review Completed',
                      message: `Feedback is ready for your CV "${r.cvTitle}".`,
                      type: 'system',
                    });
                    await loadAllAdmin();
                    showToast('CV review completed', 'success');
                  }}
                  className="px-3 py-1.5 bg-blue-800 text-white rounded-md cursor-pointer"
                >
                  Complete Review & Notify
                </button>
              </div>
            </div>
          ))}
          {cvReviews.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
              No pending CV review requests.
            </div>
          )}
        </div>
      ) : tab === 'settings' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await savePlatformSettings(formSettings);
              await writeAuditLog({
                actorId: user.uid,
                actorEmail: profile.email,
                action: 'UPDATE_PLATFORM_SETTINGS',
                entityType: 'settings',
                entityId: 'global',
                details: `Updated platform settings (${formSettings.platformName}).`,
              });
              await onRefreshGlobal();
              showToast('Platform settings saved', 'success');
            }}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs"
          >
            <h2 className="text-base font-bold text-slate-900">Configurable Platform Settings</h2>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Platform Name</label>
              <input type="text" value={formSettings.platformName} onChange={(e) => setFormSettings({ ...formSettings, platformName: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Free Job Limit</label>
                <input type="number" value={formSettings.freeJobLimit} onChange={(e) => setFormSettings({ ...formSettings, freeJobLimit: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Featured (ETB)</label>
                <input type="number" value={formSettings.featuredPriceEtb} onChange={(e) => setFormSettings({ ...formSettings, featuredPriceEtb: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">CV Review (ETB)</label>
                <input type="number" value={formSettings.cvReviewPriceEtb} onChange={(e) => setFormSettings({ ...formSettings, cvReviewPriceEtb: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Telebirr Merchant Display</label>
              <input type="text" value={formSettings.telebirrMerchant} onChange={(e) => setFormSettings({ ...formSettings, telebirrMerchant: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">CBE Account Display</label>
              <input type="text" value={formSettings.cbeAccount} onChange={(e) => setFormSettings({ ...formSettings, cbeAccount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Telegram Bot Username</label>
              <input type="text" value={formSettings.telegramBotUsername || ''} onChange={(e) => setFormSettings({ ...formSettings, telegramBotUsername: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" className="px-4 py-2 bg-blue-800 text-white rounded-lg font-medium cursor-pointer">
              Save Settings
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3 text-xs">
            <h2 className="text-base font-bold text-slate-900">Subscription Plan Pricing (ETB)</h2>
            {plans.map((p) => (
              <div key={p.id} className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{p.name}</p>
                  <p className="text-slate-500">{p.audience} · {p.durationDays} days</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{formatEtb(p.priceEtb)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      const nextPrice = p.priceEtb === 0 ? 0 : p.priceEtb + 100;
                      await upsertPlan({ ...p, priceEtb: nextPrice });
                      await onRefreshGlobal();
                      showToast('Plan updated', 'success');
                    }}
                    className="px-2.5 py-1 border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    +100 ETB
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'telegram_bot' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-800" />
                <h2 className="text-base font-bold text-slate-900">Telegram Bot Connection</h2>
              </div>
              <button
                type="button"
                onClick={loadTelegramStatus}
                className="px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Refresh</span>
              </button>
            </div>

            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Bot Token Secret</span>
                <span className={`font-semibold ${tgStatus?.configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {tgStatus?.configured ? 'Configured' : 'Missing TELEGRAM_BOT_TOKEN'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Connected Bot</span>
                <span className="font-mono font-medium text-slate-900">
                  {tgStatus?.bot ? `@${tgStatus.bot.username} (${tgStatus.bot.first_name})` : 'Not connected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-600">Transport Mode</span>
                <span className={`font-semibold ${tgStatus?.pollingActive || tgStatus?.webhook?.url ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {tgStatus?.pollingActive
                    ? 'Live Polling Mode (Active)'
                    : tgStatus?.webhook?.url
                      ? 'Webhook Mode (Active)'
                      : 'Not activated'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-600 shrink-0">Active Webhook</span>
                <span className="font-mono text-slate-800 truncate">
                  {tgStatus?.webhook?.url || 'None (using direct polling)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-slate-600 shrink-0">Mini App Button</span>
                <span className="font-mono text-slate-800 truncate">
                  {tgStatus?.menuButton?.web_app?.url || 'Not configured'}
                </span>
              </div>
              {tgStatus?.webhook?.last_error_message && (
                <p className="text-red-700">Last Telegram error: {tgStatus.webhook.last_error_message}</p>
              )}
            </div>

            {!tgStatus?.configured && (
              <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/70 space-y-1.5 text-slate-800">
                <p className="font-semibold text-slate-900">Create your Telegram Bot in 30 seconds:</p>
                <p>1. Open <span className="font-mono font-semibold">@BotFather</span> in Telegram and send <span className="font-mono font-semibold">/newbot</span>.</p>
                <p>2. Follow the prompts to pick a display name (e.g. AddisWork Alerts) and username ending in <span className="font-mono">bot</span>.</p>
                <p>3. Copy the HTTP API token it gives you and save it in AI Studio <strong>Settings &gt; Secrets</strong> as <span className="font-mono font-semibold">TELEGRAM_BOT_TOKEN</span>.</p>
                <p>4. Return here and click <strong>Activate Bot</strong>.</p>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-semibold text-slate-900">
                Telegram Mini App (&ldquo;Open&rdquo; Button) Public HTTPS URL
              </label>
              <input
                type="url"
                value={miniAppUrlInput}
                onChange={(e) => setMiniAppUrlInput(e.target.value)}
                placeholder={tgStatus?.menuButton?.web_app?.url || 'https://addiswork-platform.onrender.com'}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
              />
              <p className="text-slate-500">
                Sets the chat-bar <strong>Open App</strong> button via Bot API. To add the blue <strong>Open</strong> pill in the Telegram chat list, also open <span className="font-mono">@BotFather</span> &gt; <span className="font-mono">/mybots</span> &gt; <strong>Bot Settings</strong> &gt; <strong>Configure Mini App</strong> &gt; <strong>Enable Mini App</strong> with this URL.
              </p>
            </div>

            <div className="space-y-1.5 text-slate-600">
              <p className="font-semibold text-slate-900">Built-in Bot Commands Ready to Register:</p>
              <p className="font-mono">/start · /jobs · /search &lt;keyword&gt; · /chatid · /tips · /help</p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={tgBusy || !tgStatus?.configured}
                onClick={async () => {
                  setTgBusy(true);
                  try {
                    const token = await user.getIdToken();
                    const resp = await fetch('/api/telegram/setup', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({
                        mode: 'auto',
                        ...(miniAppUrlInput.trim() ? { miniAppUrl: miniAppUrlInput.trim() } : {}),
                      }),
                    });
                    const data = await resp.json();
                    if (!resp.ok) throw new Error(data.error || 'Setup failed');
                    if (data.bot?.username && formSettings.telegramBotUsername !== `@${data.bot.username}`) {
                      const updated = { ...formSettings, telegramBotUsername: `@${data.bot.username}` };
                      setFormSettings(updated);
                      await savePlatformSettings(updated);
                      await onRefreshGlobal();
                    }
                    await loadTelegramStatus();
                    showToast(
                      data.menuButtonConfigured
                        ? 'Bot & Mini App "Open" button activated!'
                        : data.mode === 'polling'
                          ? 'Bot commands registered & Live Polling Mode started!'
                          : 'Bot commands & Webhook activated!',
                      'success',
                    );
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : 'Bot activation failed', 'error');
                  } finally {
                    setTgBusy(false);
                  }
                }}
                className="px-4 py-2 bg-blue-800 text-white rounded-lg font-medium hover:bg-blue-900 disabled:opacity-50 cursor-pointer"
              >
                {tgBusy ? 'Configuring...' : 'Activate Bot & Mini App'}
              </button>
              <button
                type="button"
                disabled={tgBusy || !tgStatus?.configured}
                onClick={async () => {
                  setTgBusy(true);
                  try {
                    const token = await user.getIdToken();
                    const resp = await fetch('/api/telegram/setup', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                      body: JSON.stringify({
                        mode: 'polling',
                        ...(miniAppUrlInput.trim() ? { miniAppUrl: miniAppUrlInput.trim() } : {}),
                      }),
                    });
                    const data = await resp.json();
                    if (!resp.ok) throw new Error(data.error || 'Failed to switch to polling');
                    await loadTelegramStatus();
                    showToast('Switched bot to direct Live Polling Mode!', 'success');
                  } catch (err: unknown) {
                    showToast(err instanceof Error ? err.message : 'Switch failed', 'error');
                  } finally {
                    setTgBusy(false);
                  }
                }}
                className="px-4 py-2 border border-slate-300 text-slate-800 rounded-lg font-medium hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                Use Direct Polling
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs">
            <h2 className="text-base font-bold text-slate-900">Broadcast Approved Job Alert</h2>
            <p className="text-slate-600">
              {tgAlerts.filter((t) => t.enabled && t.chatId).length} active subscribers have a Chat ID linked (out of {tgAlerts.length} alert profiles).
            </p>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Select Approved Job to Dispatch</label>
              <select
                value={broadcastJobId}
                onChange={(e) => setBroadcastJobId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Choose an approved job...</option>
                {jobs
                  .filter((j) => j.status === 'approved')
                  .map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} — {j.companyName} ({j.city})
                    </option>
                  ))}
              </select>
            </div>

            <button
              type="button"
              disabled={tgBusy || !tgStatus?.configured || !broadcastJobId}
              onClick={async () => {
                const job = jobs.find((j) => j.id === broadcastJobId);
                if (!job) return;
                const matchingChatIds = tgAlerts
                  .filter((a) => {
                    if (!a.enabled || !a.chatId) return false;
                    const catOk = a.categories.length === 0 || a.categories.includes(job.category);
                    const cityOk = a.cities.length === 0 || a.cities.includes(job.city);
                    return catOk && cityOk;
                  })
                  .map((a) => a.chatId!)
                  .slice(0, 50);

                if (matchingChatIds.length === 0) {
                  showToast('No enabled subscribers with a Chat ID matched this job filter', 'info');
                  return;
                }

                setTgBusy(true);
                try {
                  const token = await user.getIdToken();
                  const resp = await fetch('/api/telegram/broadcast', {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                      chatIds: matchingChatIds,
                      job: {
                        id: job.id,
                        title: job.title,
                        companyName: job.companyName,
                        city: job.city,
                        employmentType: job.employmentType,
                        experienceLevel: job.experienceLevel,
                        category: job.category,
                        salaryMin: job.salaryMin,
                        salaryMax: job.salaryMax,
                        salaryCurrency: job.salaryCurrency,
                        deadline: job.deadline,
                        isFeatured: job.isFeatured,
                        skills: job.skills || [],
                      },
                    }),
                  });
                  const data = await resp.json();
                  if (!resp.ok) throw new Error(data.error || 'Broadcast failed');
                  await writeAuditLog({
                    actorId: user.uid,
                    actorEmail: profile.email,
                    action: 'TELEGRAM_BROADCAST',
                    entityType: 'job',
                    entityId: job.id,
                    details: `Dispatched Telegram alert to ${data.sent} subscribers (${data.failed} failed).`,
                  });
                  showToast(`Sent to ${data.sent} subscriber(s)`, 'success');
                } catch (err: unknown) {
                  showToast(err instanceof Error ? err.message : 'Broadcast error', 'error');
                } finally {
                  setTgBusy(false);
                }
              }}
              className="px-4 py-2 bg-emerald-700 text-white rounded-lg font-medium hover:bg-emerald-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{tgBusy ? 'Sending...' : 'Broadcast to Matching Subscribers'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Target</th>
                <th className="py-3 px-4 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900">{l.action}</td>
                  <td className="py-3 px-4 text-slate-600">{l.actorEmail}</td>
                  <td className="py-3 px-4 text-slate-600">{l.entityType} ({l.entityId})</td>
                  <td className="py-3 px-4 text-slate-700">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation Dialog for Destructive Job Delete */}
      {confirmDeleteJob && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Confirm Permanent Removal</h2>
            <p className="text-sm text-slate-600">
              Remove &ldquo;{confirmDeleteJob.title}&rdquo; by {confirmDeleteJob.companyName}? This action is logged and cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDeleteJob(null)} className="px-4 py-2 text-xs border border-slate-300 rounded-lg cursor-pointer">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteJobListing(confirmDeleteJob.id);
                  await writeAuditLog({
                    actorId: user.uid,
                    actorEmail: profile.email,
                    action: 'JOB_DELETED',
                    entityType: 'job',
                    entityId: confirmDeleteJob.id,
                    details: `Permanently removed job "${confirmDeleteJob.title}".`,
                  });
                  setConfirmDeleteJob(null);
                  await loadAllAdmin();
                  await onRefreshGlobal();
                  showToast('Job permanently deleted', 'info');
                }}
                className="px-4 py-2 text-xs font-medium bg-red-700 text-white rounded-lg cursor-pointer"
              >
                Delete Listing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
