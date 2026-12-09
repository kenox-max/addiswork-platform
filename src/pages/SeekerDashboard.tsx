import React, { useEffect, useState } from 'react';
import { Bell, Bookmark, FileCheck, Send, UserCheck } from 'lucide-react';
import type {
  CandidateCV,
  CvReviewRequest,
  JobApplication,
  JobListing,
  NotificationItem,
  PaymentRecord,
  PlatformSettings,
  SavedJob,
  TelegramAlertConfig,
} from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { getTelegramMiniAppUser } from '../lib/telegram-webapp.ts';
import {
  ETHIOPIAN_CITIES,
  EXPERIENCE_LEVELS,
  JOB_CATEGORIES,
  formatEtb,
  isValidEthiopianPhone,
  normalizeEthiopianPhone,
} from '../lib/validation.ts';
import {
  fetchTelegramAlert,
  fetchUserCvReviews,
  fetchUserPayments,
  markNotificationRead,
  saveTelegramAlert,
  updateUserProfile,
} from '../lib/firestore-service.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface SeekerDashboardProps {
  jobs: JobListing[];
  savedJobs: SavedJob[];
  applications: JobApplication[];
  cvs: CandidateCV[];
  notifications: NotificationItem[];
  settings: PlatformSettings;
  onSelectJob: (jobId: string) => void;
  onToggleSave: (job: JobListing) => Promise<void>;
  onRefreshAll: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

export function SeekerDashboard({
  jobs,
  savedJobs,
  applications,
  cvs,
  notifications,
  settings,
  onSelectJob,
  onToggleSave,
  onRefreshAll,
  onNavigate,
}: SeekerDashboardProps) {
  const { user, profile, refreshProfile, logout, getIdToken } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'overview' | 'profile' | 'telegram' | 'billing'>('overview');
  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [city, setCity] = useState(profile?.city || 'Addis Ababa');
  const [headline, setHeadline] = useState(profile?.headline || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [tgConfig, setTgConfig] = useState<TelegramAlertConfig | null>(null);
  const [tgUsername, setTgUsername] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgFrequency, setTgFrequency] = useState<'instant' | 'daily' | 'weekly'>('daily');
  const [tgCategories, setTgCategories] = useState<string[]>([]);
  const [tgCities, setTgCities] = useState<string[]>(['Addis Ababa']);
  const [tgLevels, setTgLevels] = useState<string[]>([]);
  const [tgEnabled, setTgEnabled] = useState(false);
  const [tgDeadlines, setTgDeadlines] = useState(true);
  const [tgStatusAlerts, setTgStatusAlerts] = useState(true);
  const [savingTg, setSavingTg] = useState(false);
  const [testingTg, setTestingTg] = useState(false);

  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [cvReviews, setCvReviews] = useState<CvReviewRequest[]>([]);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName);
      setPhone(profile.phone || '');
      setCity(profile.city);
      setHeadline(profile.headline || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  useEffect(() => {
    if (!user) return;
    const tgMiniUser = getTelegramMiniAppUser();
    void fetchTelegramAlert(user.uid).then((cfg) => {
      if (cfg) {
        setTgConfig(cfg);
        setTgUsername(cfg.telegramUsername || (tgMiniUser?.username ? `@${tgMiniUser.username}` : ''));
        setTgChatId(cfg.chatId || (tgMiniUser?.id ? String(tgMiniUser.id) : ''));
        setTgFrequency(cfg.frequency);
        setTgCategories(cfg.categories || []);
        setTgCities(cfg.cities || []);
        setTgLevels(cfg.experienceLevels || []);
        setTgEnabled(cfg.enabled);
        setTgDeadlines(cfg.notifyDeadlines);
        setTgStatusAlerts(cfg.notifyStatusUpdates);
      } else if (tgMiniUser) {
        if (tgMiniUser.username) setTgUsername(`@${tgMiniUser.username}`);
        setTgChatId(String(tgMiniUser.id));
      }
    });
    void fetchUserPayments(user.uid).then(setPayments);
    void fetchUserCvReviews(user.uid).then(setCvReviews);
  }, [user]);

  if (!user || !profile) {
    return null;
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidEthiopianPhone(phone)) {
      showToast('Enter a valid Ethiopian phone (+2519... or 09...)', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserProfile(user.uid, {
        fullName: fullName.trim(),
        phone: normalizeEthiopianPhone(phone),
        city,
        headline: headline.trim(),
        bio: bio.trim(),
      });
      await refreshProfile();
      showToast('Profile updated', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveTelegram = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTg(true);
    try {
      const code = tgConfig?.verificationCode || `AW-${user.uid.slice(0, 6).toUpperCase()}`;
      const payload: Omit<TelegramAlertConfig, 'createdAt' | 'updatedAt'> = {
        userId: user.uid,
        telegramUsername: tgUsername.trim(),
        chatId: tgChatId.trim(),
        verificationCode: code,
        connected: Boolean(tgChatId.trim()),
        enabled: tgEnabled,
        frequency: tgFrequency,
        categories: tgCategories,
        cities: tgCities,
        experienceLevels: tgLevels,
        notifyDeadlines: tgDeadlines,
        notifyStatusUpdates: tgStatusAlerts,
      };
      await saveTelegramAlert(payload, !tgConfig);
      const reloaded = await fetchTelegramAlert(user.uid);
      setTgConfig(reloaded);
      showToast('Telegram alert preferences saved', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save Telegram config', 'error');
    } finally {
      setSavingTg(false);
    }
  };

  const handleSendTestTelegram = async () => {
    if (!tgChatId.trim()) {
      showToast('Enter your Telegram Chat ID first', 'info');
      return;
    }
    setTestingTg(true);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/telegram/dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          chatId: tgChatId.trim(),
          text: `<b>AddisWork Job Alerts Connected</b>\n\nHi ${profile.fullName}, your Telegram alert preferences (${tgFrequency}) are active for ${tgCities.join(', ') || 'Ethiopia'}.`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Telegram test failed');
      }
      showToast('Test Telegram alert sent!', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not send Telegram alert', 'error');
    } finally {
      setTestingTg(false);
    }
  };

  const toggleArr = (arr: string[], val: string, setter: (v: string[]) => void) => {
    if (arr.includes(val)) setter(arr.filter((x) => x !== val));
    else setter([...arr, val]);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {profile.fullName}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {profile.city} · {profile.isPremium ? 'Career Pro Active' : 'Free Job Seeker Account'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('cv_builder')}
            className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
          >
            Open CV Builder
          </button>
          <button
            type="button"
            onClick={() => onNavigate('tracker')}
            className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Application Tracker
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
          { id: 'overview', label: 'Overview & Saved Jobs' },
          { id: 'profile', label: 'My Profile' },
          { id: 'telegram', label: 'Telegram Alerts' },
          { id: 'billing', label: 'Payments & Reviews' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* KPI Row */}
            <div className="grid grid-cols-3 bg-white border border-slate-200 rounded-xl divide-x divide-slate-200">
              <div className="p-5">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{applications.length}</p>
                <p className="text-xs text-slate-500 mt-1">Applications submitted</p>
              </div>
              <div className="p-5">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{savedJobs.length}</p>
                <p className="text-xs text-slate-500 mt-1">Saved jobs</p>
              </div>
              <div className="p-5">
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{cvs.length}</p>
                <p className="text-xs text-slate-500 mt-1">Saved CV drafts</p>
              </div>
            </div>

            {/* Saved Jobs */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Bookmark className="w-4 h-4 text-blue-800" />
                  <span>Saved Opportunities</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="text-xs text-blue-800 hover:underline cursor-pointer"
                >
                  Find more jobs
                </button>
              </div>
              {savedJobs.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">No saved jobs yet. Bookmark listings while browsing.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {savedJobs.map((s) => {
                    const matchedJob = jobs.find((j) => j.id === s.jobId);
                    return (
                      <div key={s.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <button
                            type="button"
                            onClick={() => onSelectJob(s.jobId)}
                            className="text-sm font-semibold text-slate-900 hover:text-blue-800 cursor-pointer"
                          >
                            {s.jobTitle}
                          </button>
                          <p className="text-xs text-slate-500">
                            {s.companyName} · {s.city} · Due {s.deadline || 'Open'}
                          </p>
                        </div>
                        {matchedJob && (
                          <button
                            type="button"
                            onClick={() => onToggleSave(matchedJob)}
                            className="text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Notifications Column */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-800" />
              <span>Notifications</span>
            </h2>
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-500">No new alerts yet.</p>
            ) : (
              <div className="space-y-3">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`p-3 rounded-lg border text-xs space-y-1 ${
                      n.read ? 'bg-white border-slate-200' : 'bg-blue-50/50 border-blue-200'
                    }`}
                  >
                    <div className="flex justify-between gap-2">
                      <p className="font-semibold text-slate-900">{n.title}</p>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationRead(n.id);
                            await onRefreshAll();
                          }}
                          className="text-blue-800 hover:underline shrink-0 cursor-pointer"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="text-slate-600">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="bg-white border border-slate-200 rounded-xl p-6 max-w-2xl space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-800" />
            <span>Personal & Career Profile</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ethiopian Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+251911223344"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {ETHIOPIAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Headline</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-5 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      )}

      {tab === 'telegram' && (
        <form onSubmit={handleSaveTelegram} className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-bold text-slate-900">Telegram Job Alerts</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Open{' '}
                <a
                  href={`https://t.me/${(settings.telegramBotUsername || 'AddisWorkAlertsBot').replace(/^@/, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono font-medium text-blue-800 hover:underline"
                >
                  {settings.telegramBotUsername || '@AddisWorkAlertsBot'}
                </a>{' '}
                in Telegram and send <span className="font-mono font-semibold">/start</span> to receive your numeric Chat ID.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={tgEnabled}
                onChange={(e) => setTgEnabled(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Enable Telegram Alerts</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Telegram Username</label>
              <input
                type="text"
                value={tgUsername}
                onChange={(e) => setTgUsername(e.target.value)}
                placeholder="@username"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Telegram Chat ID</label>
              <input
                type="text"
                value={tgChatId}
                onChange={(e) => setTgChatId(e.target.value)}
                placeholder="e.g. 582910421"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notification Frequency</label>
              <select
                value={tgFrequency}
                onChange={(e) => setTgFrequency(e.target.value as typeof tgFrequency)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="instant">Instant (As Approved)</option>
                <option value="daily">Daily Digest</option>
                <option value="weekly">Weekly Summary</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">Preferred Categories</p>
            <div className="flex flex-wrap gap-1.5">
              {JOB_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleArr(tgCategories, cat, setTgCategories)}
                  className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                    tgCategories.includes(cat)
                      ? 'bg-blue-800 text-white border-blue-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">Preferred Cities</p>
            <div className="flex flex-wrap gap-1.5">
              {ETHIOPIAN_CITIES.slice(0, 10).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => toggleArr(tgCities, c, setTgCities)}
                  className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                    tgCities.includes(c)
                      ? 'bg-blue-800 text-white border-blue-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-700">Experience Levels</p>
            <div className="flex flex-wrap gap-1.5">
              {EXPERIENCE_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => toggleArr(tgLevels, lvl, setTgLevels)}
                  className={`px-2.5 py-1 text-xs rounded-md border cursor-pointer ${
                    tgLevels.includes(lvl)
                      ? 'bg-blue-800 text-white border-blue-800'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-slate-700">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgDeadlines}
                onChange={(e) => setTgDeadlines(e.target.checked)}
              />
              <span>Upcoming deadline reminders</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={tgStatusAlerts}
                onChange={(e) => setTgStatusAlerts(e.target.checked)}
              />
              <span>Application status change updates</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={savingTg}
              className="px-5 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
            >
              {savingTg ? 'Saving...' : 'Save Preferences'}
            </button>
            <button
              type="button"
              disabled={testingTg}
              onClick={handleSendTestTelegram}
              className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{testingTg ? 'Sending...' : 'Send Test Alert'}</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'billing' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Payment Submissions (ETB)</h2>
              <button
                type="button"
                onClick={() => onNavigate('pricing')}
                className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                Upgrade Plan
              </button>
            </div>
            {payments.length === 0 ? (
              <p className="text-sm text-slate-500">No payment records yet.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {payments.map((p) => (
                  <div key={p.id} className="py-3 flex justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{p.planName}</p>
                      <p className="text-slate-500 font-mono">
                        Ref: {p.referenceCode} · Tx: {p.transactionId}
                      </p>
                      {p.reviewNote && <p className="text-slate-600 mt-1">{p.reviewNote}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-semibold text-slate-900">{formatEtb(p.amountEtb)}</p>
                      <p className={`capitalize font-medium ${p.status === 'approved' ? 'text-emerald-700' : p.status === 'rejected' ? 'text-red-700' : 'text-amber-700'}`}>
                        {p.status}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-blue-800" />
              <span>CV Review Requests</span>
            </h2>
            {cvReviews.length === 0 ? (
              <p className="text-sm text-slate-500">Submit any saved CV from the CV Builder for expert review.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {cvReviews.map((r) => (
                  <div key={r.id} className="py-3 space-y-1">
                    <div className="flex justify-between">
                      <p className="font-semibold text-slate-900">{r.cvTitle}</p>
                      <span className="capitalize font-medium text-blue-800">{r.status.replace('_', ' ')}</span>
                    </div>
                    {r.reviewerFeedback && (
                      <p className="text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                        {r.reviewerFeedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
