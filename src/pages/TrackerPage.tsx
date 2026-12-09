import React, { useMemo, useState } from 'react';
import { Calendar, Kanban, List, Plus, Trash2 } from 'lucide-react';
import type {
  ApplicationStatus,
  JobApplication,
  TrackedApplication,
} from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { APPLICATION_STATUSES, ETHIOPIAN_CITIES } from '../lib/validation.ts';
import {
  deleteTrackedApplication,
  makeId,
  upsertTrackedApplication,
  withdrawApplication,
} from '../lib/firestore-service.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface TrackerPageProps {
  applications: JobApplication[];
  trackedExternal: TrackedApplication[];
  onRefresh: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

interface UnifiedTrackerItem {
  id: string;
  origin: 'platform' | 'external';
  jobTitle: string;
  companyName: string;
  city: string;
  status: ApplicationStatus;
  appliedDate: string;
  deadline: string;
  interviewDate: string;
  notes: string;
  rawExternal?: TrackedApplication;
}

const BOARD_STATUSES: ApplicationStatus[] = [
  'Submitted',
  'Under Review',
  'Shortlisted',
  'Interview',
  'Hired',
  'Rejected',
];

export function TrackerPage({
  applications,
  trackedExternal,
  onRefresh,
  onNavigate,
}: TrackerPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [viewMode, setViewMode] = useState<'kanban' | 'list' | 'calendar'>('kanban');
  const [showAddModal, setShowAddModal] = useState(false);

  const [extTitle, setExtTitle] = useState('');
  const [extCompany, setExtCompany] = useState('');
  const [extCity, setExtCity] = useState<string>('Addis Ababa');
  const [extUrl, setExtUrl] = useState('');
  const [extStatus, setExtStatus] = useState<ApplicationStatus>('Submitted');
  const [extAppliedDate, setExtAppliedDate] = useState(new Date().toISOString().slice(0, 10));
  const [extDeadline, setExtDeadline] = useState('');
  const [extInterviewDate, setExtInterviewDate] = useState('');
  const [extNotes, setExtNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const unified: UnifiedTrackerItem[] = useMemo(() => {
    const plat: UnifiedTrackerItem[] = applications.map((a) => ({
      id: a.id,
      origin: 'platform',
      jobTitle: a.jobTitle,
      companyName: a.companyName,
      city: 'Ethiopia',
      status: a.status,
      appliedDate: a.createdAt?.toDate ? a.createdAt.toDate().toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      deadline: a.deadline || '',
      interviewDate: a.interviewDate || '',
      notes: a.employerNotes || '',
    }));

    const ext: UnifiedTrackerItem[] = trackedExternal.map((t) => ({
      id: t.id,
      origin: 'external',
      jobTitle: t.jobTitle,
      companyName: t.companyName,
      city: t.city || 'Addis Ababa',
      status: t.status,
      appliedDate: t.appliedDate,
      deadline: t.deadline || '',
      interviewDate: t.interviewDate || '',
      notes: t.notes || '',
      rawExternal: t,
    }));

    return [...plat, ...ext];
  }, [applications, trackedExternal]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {
      Total: unified.length,
      Submitted: 0,
      'Under Review': 0,
      Shortlisted: 0,
      Interview: 0,
      Rejected: 0,
      Hired: 0,
    };
    for (const item of unified) {
      if (item.status in map) map[item.status] += 1;
    }
    return map;
  }, [unified]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto my-16 px-4 text-center space-y-4">
        <h1 className="text-2xl font-bold text-slate-900">Application Tracker</h1>
        <p className="text-sm text-slate-600">
          Sign in to track your AddisWork applications and manually log external job applications.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="px-5 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg cursor-pointer"
        >
          Sign In to Track Applications
        </button>
      </div>
    );
  }

  const handleAddExternal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.emailVerified) {
      showToast('Please verify your email first', 'error');
      return;
    }
    setSaving(true);
    try {
      await upsertTrackedApplication(
        {
          id: makeId('ext'),
          userId: user.uid,
          source: 'external',
          jobTitle: extTitle.trim(),
          companyName: extCompany.trim(),
          city: extCity,
          externalUrl: extUrl.trim(),
          status: extStatus,
          appliedDate: extAppliedDate,
          deadline: extDeadline,
          interviewDate: extInterviewDate,
          notes: extNotes.trim(),
        },
        true,
      );
      showToast('External application logged', 'success');
      setShowAddModal(false);
      setExtTitle('');
      setExtCompany('');
      setExtUrl('');
      setExtNotes('');
      await onRefresh();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save entry', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleExternalStatusChange = async (item: UnifiedTrackerItem, nextStatus: ApplicationStatus) => {
    if (!item.rawExternal) return;
    try {
      await upsertTrackedApplication({ ...item.rawExternal, status: nextStatus }, false);
      await onRefresh();
      showToast('Status updated', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    }
  };

  const handleWithdrawPlatform = async (id: string) => {
    try {
      await withdrawApplication(id);
      await onRefresh();
      showToast('Application withdrawn', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to withdraw', 'error');
    }
  };

  // Calendar events grouped by date
  const calendarEvents = useMemo(() => {
    const events: Array<{ date: string; kind: 'Interview' | 'Deadline' | 'Applied'; item: UnifiedTrackerItem }> = [];
    for (const item of unified) {
      if (item.interviewDate) events.push({ date: item.interviewDate, kind: 'Interview', item });
      if (item.deadline) events.push({ date: item.deadline, kind: 'Deadline', item });
      if (!item.interviewDate && !item.deadline && item.appliedDate) {
        events.push({ date: item.appliedDate, kind: 'Applied', item });
      }
    }
    return events.sort((a, b) => a.date.localeCompare(b.date));
  }, [unified]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Job Application Tracker</h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor platform submissions and external applications in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 bg-slate-100 border border-slate-200 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'kanban' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'calendar' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add External Job</span>
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        {Object.entries(counts).map(([label, val]) => (
          <div key={label} className="p-4">
            <p className="text-xl font-bold text-slate-900 tabular-nums">{val}</p>
            <p className="text-xs text-slate-500 mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {unified.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">No applications tracked yet</p>
          <p className="text-sm text-slate-600">
            Apply to a verified listing or log an external application to see your pipeline here.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="px-4 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg cursor-pointer"
            >
              Browse Jobs
            </button>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-lg cursor-pointer"
            >
              Add External Application
            </button>
          </div>
        </div>
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {BOARD_STATUSES.map((col) => {
            const items = unified.filter((i) => i.status === col);
            return (
              <div key={col} className="bg-slate-100 border border-slate-200 rounded-xl p-3 space-y-3 min-h-[260px]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 px-1">
                  <span>{col}</span>
                  <span className="font-mono tabular-nums text-slate-500">{items.length}</span>
                </div>
                <div className="space-y-2.5">
                  {items.map((item) => (
                    <div key={item.id} className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span className="font-medium text-slate-700 truncate">{item.companyName}</span>
                        <span className={item.origin === 'external' ? 'text-amber-700 font-medium' : 'text-blue-800 font-medium'}>
                          {item.origin === 'external' ? 'External' : 'Platform'}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-slate-900 line-clamp-2">{item.jobTitle}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Applied {item.appliedDate}
                        {item.interviewDate ? ` · Interview ${item.interviewDate}` : ''}
                      </p>
                      {item.origin === 'external' ? (
                        <select
                          value={item.status}
                          onChange={(e) => handleExternalStatusChange(item, e.target.value as ApplicationStatus)}
                          className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                        >
                          {APPLICATION_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      ) : (
                        !(item.status === 'Hired' || item.status === 'Rejected' || item.status === 'Withdrawn') && (
                          <button
                            type="button"
                            onClick={() => handleWithdrawPlatform(item.id)}
                            className="text-[11px] text-red-700 hover:underline cursor-pointer"
                          >
                            Withdraw
                          </button>
                        )
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'list' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 bg-slate-50">
              <tr>
                <th className="py-3 px-4 font-semibold">Position</th>
                <th className="py-3 px-4 font-semibold">Organization</th>
                <th className="py-3 px-4 font-semibold">Source</th>
                <th className="py-3 px-4 font-semibold">Applied</th>
                <th className="py-3 px-4 font-semibold">Deadline / Interview</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {unified.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-medium text-slate-900">{item.jobTitle}</td>
                  <td className="py-3 px-4 text-slate-700">{item.companyName}</td>
                  <td className="py-3 px-4">
                    <span className={item.origin === 'external' ? 'text-amber-700 font-medium' : 'text-blue-800 font-medium'}>
                      {item.origin === 'external' ? 'External' : 'AddisWork'}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">{item.appliedDate}</td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                    {item.interviewDate ? `Int: ${item.interviewDate}` : item.deadline || '—'}
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900">{item.status}</td>
                  <td className="py-3 px-4 text-right">
                    {item.origin === 'external' ? (
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteTrackedApplication(item.id);
                          await onRefresh();
                          showToast('Entry removed', 'info');
                        }}
                        className="text-red-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    ) : (
                      !(item.status === 'Hired' || item.status === 'Rejected' || item.status === 'Withdrawn') && (
                        <button
                          type="button"
                          onClick={() => handleWithdrawPlatform(item.id)}
                          className="text-red-700 hover:underline cursor-pointer"
                        >
                          Withdraw
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Upcoming Deadlines & Interview Schedule</h2>
          <div className="divide-y divide-slate-100">
            {calendarEvents.map((ev, i) => (
              <div key={`${ev.item.id}_${i}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-4">
                  <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums w-24 shrink-0">
                    {ev.date}
                  </span>
                  <span className={`text-xs font-medium ${ev.kind === 'Interview' ? 'text-emerald-700' : 'text-blue-800'}`}>
                    {ev.kind}
                  </span>
                  <span className="font-medium text-slate-900">{ev.item.jobTitle}</span>
                  <span className="text-slate-500 text-xs">{ev.item.companyName}</span>
                </div>
                <span className="text-xs text-slate-600">{ev.item.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add External Application Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Log External Job Application</h2>
            <p className="text-xs text-slate-600">
              Clearly tracked alongside your AddisWork applications.
            </p>
            <form onSubmit={handleAddExternal} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Job Title"
                value={extTitle}
                onChange={(e) => setExtTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                required
                placeholder="Company / NGO Name"
                value={extCompany}
                onChange={(e) => setExtCompany(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={extCity}
                  onChange={(e) => setExtCity(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {ETHIOPIAN_CITIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select
                  value={extStatus}
                  onChange={(e) => setExtStatus(e.target.value as ApplicationStatus)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {APPLICATION_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Applied Date</label>
                  <input
                    type="date"
                    required
                    value={extAppliedDate}
                    onChange={(e) => setExtAppliedDate(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Deadline</label>
                  <input
                    type="date"
                    value={extDeadline}
                    onChange={(e) => setExtDeadline(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Interview</label>
                  <input
                    type="date"
                    value={extInterviewDate}
                    onChange={(e) => setExtInterviewDate(e.target.value)}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <input
                type="url"
                placeholder="External Listing URL (optional)"
                value={extUrl}
                onChange={(e) => setExtUrl(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                placeholder="Notes..."
                value={extNotes}
                onChange={(e) => setExtNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
