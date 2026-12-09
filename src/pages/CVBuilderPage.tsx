import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CandidateCV } from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import {
  calculateCvCompleteness,
  type CVCertificationItem,
  type CVEducationItem,
  type CVExperienceItem,
  type CVLanguageItem,
  type CVProjectItem,
  type CVReferenceItem,
} from '../lib/validation.ts';
import {
  deleteCandidateCV,
  makeId,
  saveCandidateCV,
  submitCvReviewRequest,
} from '../lib/firestore-service.ts';
import { exportCvToA4Pdf } from '../lib/pdf-export.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface CVBuilderPageProps {
  cvs: CandidateCV[];
  onRefreshCVs: () => Promise<void>;
  onNavigate: (route: AppRoute) => void;
}

const DEFAULT_ORDER = [
  'summary',
  'experience',
  'internships',
  'education',
  'skills',
  'projects',
  'certifications',
  'languages',
  'references',
];

const SECTION_LABELS: Record<string, string> = {
  summary: 'Professional Summary',
  experience: 'Work Experience',
  internships: 'Internships',
  education: 'Education',
  skills: 'Skills',
  projects: 'Projects',
  certifications: 'Certifications',
  languages: 'Languages',
  references: 'References',
};

function createBlankCV(userId: string, fullName = '', email = '', phone = '', city = 'Addis Ababa'): CandidateCV {
  const draft: CandidateCV = {
    id: makeId('cv'),
    userId,
    title: 'Primary Ethiopian CV',
    template: 'modern',
    personalInfo: {
      fullName,
      headline: 'Software Engineer / Analyst',
      email,
      phone,
      city,
      linkedin: '',
      portfolio: '',
    },
    summary: '',
    education: [],
    experience: [],
    internships: [],
    skills: [],
    projects: [],
    certifications: [],
    languages: [{ id: makeId('lang'), language: 'Amharic', proficiency: 'Native' }, { id: makeId('lang'), language: 'English', proficiency: 'Fluent' }],
    references: [],
    sectionOrder: [...DEFAULT_ORDER],
    completenessScore: 0,
  };
  draft.completenessScore = calculateCvCompleteness(draft);
  return draft;
}

export function CVBuilderPage({ cvs, onRefreshCVs, onNavigate }: CVBuilderPageProps) {
  const { user, profile, isAdmin, getIdToken } = useAuth();
  const { showToast } = useToast();

  const [activeCv, setActiveCv] = useState<CandidateCV>(() =>
    cvs[0]
      ? { ...cvs[0] }
      : createBlankCV(user?.uid || 'guest', profile?.fullName || '', profile?.email || '', profile?.phone || '', profile?.city || 'Addis Ababa'),
  );
  const [isNewDraft, setIsNewDraft] = useState(!cvs[0]);
  const [skillInput, setSkillInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (cvs.length > 0 && isNewDraft && activeCv.id.startsWith('cv_') && !activeCv.personalInfo.fullName) {
      setActiveCv({ ...cvs[0] });
      setIsNewDraft(false);
    }
  }, [cvs, isNewDraft, activeCv.id, activeCv.personalInfo.fullName]);

  const updateCv = (updater: (prev: CandidateCV) => CandidateCV) => {
    setActiveCv((prev) => {
      const next = updater(prev);
      next.completenessScore = calculateCvCompleteness(next);
      return next;
    });
    if (user && user.emailVerified && !isNewDraft) {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      setAutosaveStatus('saving');
      autosaveTimer.current = setTimeout(async () => {
        try {
          setActiveCv((latest) => {
            void saveCandidateCV(latest, false).then(() => setAutosaveStatus('saved'));
            return latest;
          });
        } catch {
          setAutosaveStatus('idle');
        }
      }, 2500);
    }
  };

  const handleSave = async () => {
    if (!user) {
      onNavigate('login');
      return;
    }
    if (!user.emailVerified) {
      showToast('Please verify your email before saving CVs', 'error');
      return;
    }
    setSaving(true);
    try {
      const toSave: CandidateCV = {
        ...activeCv,
        userId: user.uid,
        completenessScore: calculateCvCompleteness(activeCv),
      };
      await saveCandidateCV(toSave, isNewDraft);
      setIsNewDraft(false);
      setAutosaveStatus('saved');
      await onRefreshCVs();
      showToast('CV saved to your account', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to save CV', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!user) {
      onNavigate('login');
      return;
    }
    const copy: CandidateCV = {
      ...activeCv,
      id: makeId('cv'),
      userId: user.uid,
      title: `${activeCv.title} (Copy)`,
    };
    setSaving(true);
    try {
      await saveCandidateCV(copy, true);
      setActiveCv(copy);
      setIsNewDraft(false);
      await onRefreshCVs();
      showToast('CV duplicated', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isNewDraft) {
      setActiveCv(createBlankCV(user?.uid || 'guest', profile?.fullName, profile?.email, profile?.phone, profile?.city));
      return;
    }
    try {
      await deleteCandidateCV(activeCv.id);
      await onRefreshCVs();
      setActiveCv(createBlankCV(user?.uid || 'guest', profile?.fullName, profile?.email, profile?.phone, profile?.city));
      setIsNewDraft(true);
      showToast('CV deleted', 'info');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to delete CV', 'error');
    }
  };

  const handleAiImproveSummary = async () => {
    if (!user) {
      onNavigate('login');
      return;
    }
    if (!profile?.isPremium && !isAdmin) {
      showToast('AI CV optimization is a Career Pro feature', 'info', 'Upgrade in Pricing or ask Admin to verify your plan.');
      return;
    }
    setAiBusy(true);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/ai/cv-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'improve_summary',
          cvData: {
            personalInfo: {
              fullName: activeCv.personalInfo.fullName || 'Candidate',
              headline: activeCv.personalInfo.headline,
              city: activeCv.personalInfo.city,
            },
            summary: activeCv.summary,
            skills: activeCv.skills,
            experience: activeCv.experience.map((e) => ({
              company: e.company,
              role: e.role,
              startDate: e.startDate,
              endDate: e.endDate,
              highlights: e.highlights,
            })),
            education: activeCv.education.map((ed) => ({
              institution: ed.institution,
              degree: ed.degree,
              field: ed.field,
            })),
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI service failed');
      if (data.resultText) {
        updateCv((prev) => ({ ...prev, summary: data.resultText }));
      }
      setAiSuggestions(data.suggestions || []);
      showToast('Summary refined using only your supplied CV details', 'success');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'AI assist failed', 'error');
    } finally {
      setAiBusy(false);
    }
  };

  const handleRequestReview = async () => {
    if (!user || !profile) {
      onNavigate('login');
      return;
    }
    if (isNewDraft) {
      showToast('Save your CV draft first before requesting review', 'info');
      return;
    }
    try {
      await submitCvReviewRequest({
        id: makeId('cvrev'),
        userId: user.uid,
        userName: profile.fullName,
        userEmail: profile.email,
        cvId: activeCv.id,
        cvTitle: activeCv.title,
        notes: `Completeness ${activeCv.completenessScore}% · Template: ${activeCv.template}`,
        status: 'pending',
      });
      showToast('CV submitted for review', 'success', 'Track reviewer feedback in your Job Seeker Dashboard.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to request CV review', 'error');
    }
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    updateCv((prev) => {
      const order = [...(prev.sectionOrder || DEFAULT_ORDER)];
      const target = idx + dir;
      if (target < 0 || target >= order.length) return prev;
      [order[idx], order[target]] = [order[target], order[idx]];
      return { ...prev, sectionOrder: order };
    });
  };

  const handleDownloadPdf = () => {
    const isPremiumTemplate = activeCv.template === 'graduate' || activeCv.template === 'technical';
    if (isPremiumTemplate && !profile?.isPremium && !isAdmin) {
      showToast('Graduate & Technical templates require Career Pro for PDF export', 'info', 'Switch to Modern or Minimal ATS for free PDF download.');
      return;
    }
    exportCvToA4Pdf(activeCv);
    showToast('A4 PDF downloaded', 'success');
  };

  const order = activeCv.sectionOrder?.length ? activeCv.sectionOrder : DEFAULT_ORDER;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">A4 Professional CV Builder</h1>
            <p className="text-xs text-slate-600 tabular-nums">
              Completeness: <span className="font-semibold text-slate-900">{activeCv.completenessScore}%</span>
              {autosaveStatus === 'saving' && ' · Autosaving...'}
              {autosaveStatus === 'saved' && ' · Saved'}
            </p>
          </div>

          {cvs.length > 0 && (
            <select
              value={isNewDraft ? '__new__' : activeCv.id}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  setActiveCv(createBlankCV(user?.uid || 'guest', profile?.fullName, profile?.email, profile?.phone, profile?.city));
                  setIsNewDraft(true);
                } else {
                  const found = cvs.find((c) => c.id === e.target.value);
                  if (found) {
                    setActiveCv({ ...found });
                    setIsNewDraft(false);
                  }
                }
              }}
              aria-label="Select CV draft"
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
            >
              {cvs.map((c) => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
              <option value="__new__">+ New Blank CV</option>
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-3.5 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            onClick={handleDuplicate}
            className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-3.5 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download A4 PDF</span>
          </button>
          <button
            type="button"
            onClick={handleRequestReview}
            className="px-3 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Request Review</span>
          </button>
          <button
            type="button"
            onClick={handleDelete}
            aria-label="Delete CV"
            className="p-2 text-xs border border-slate-300 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Structured Editor */}
        <div className="lg:col-span-6 space-y-5">
          {/* Template & Title */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CV Draft Title</label>
                <input
                  type="text"
                  value={activeCv.title}
                  onChange={(e) => updateCv((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Template Style</label>
                <select
                  value={activeCv.template}
                  onChange={(e) =>
                    updateCv((p) => ({
                      ...p,
                      template: e.target.value as CandidateCV['template'],
                    }))
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="modern">Modern Professional (Free)</option>
                  <option value="minimal_ats">Minimal ATS (Free)</option>
                  <option value="graduate">Graduate / Student (Pro)</option>
                  <option value="technical">Technical / Software Engineer (Pro)</option>
                </select>
              </div>
            </div>

            {/* Section Reorderer */}
            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Section Order</p>
              <div className="flex flex-wrap gap-1.5">
                {order.map((sec, idx) => (
                  <div
                    key={sec}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-slate-100 border border-slate-200 rounded-md text-slate-700"
                  >
                    <span>{SECTION_LABELS[sec] || sec}</span>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label={`Move ${sec} up`}
                      className="p-0.5 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === order.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label={`Move ${sec} down`}
                      className="p-0.5 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Personal Info */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Personal Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Full Name"
                value={activeCv.personalInfo.fullName}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, fullName: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Professional Headline"
                value={activeCv.personalInfo.headline}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, headline: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                placeholder="Email"
                value={activeCv.personalInfo.email}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, email: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="tel"
                placeholder="Phone (+251...)"
                value={activeCv.personalInfo.phone}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, phone: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="City (e.g. Addis Ababa)"
                value={activeCv.personalInfo.city}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, city: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="LinkedIn or GitHub URL"
                value={activeCv.personalInfo.linkedin || ''}
                onChange={(e) =>
                  updateCv((p) => ({ ...p, personalInfo: { ...p.personalInfo, linkedin: e.target.value } }))
                }
                className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* Summary + AI Assist */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Professional Summary</h2>
              <button
                type="button"
                disabled={aiBusy}
                onClick={handleAiImproveSummary}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiBusy ? 'Optimizing...' : 'AI Refine Summary'}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={activeCv.summary}
              onChange={(e) => updateCv((p) => ({ ...p, summary: e.target.value }))}
              placeholder="Concise overview of your qualifications, technical strengths, and Ethiopian/regional impact..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            {aiSuggestions.length > 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-950 space-y-1">
                <p className="font-semibold">ATS Recommendations (from your CV):</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {aiSuggestions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Work Experience & Internships */}
          {(['experience', 'internships'] as const).map((field) => (
            <div key={field} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">
                  {field === 'experience' ? 'Work Experience' : 'Internships'}
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    updateCv((p) => ({
                      ...p,
                      [field]: [
                        ...p[field],
                        {
                          id: makeId(field),
                          company: '',
                          role: '',
                          location: 'Addis Ababa',
                          startDate: '',
                          endDate: '',
                          highlights: '',
                        } as CVExperienceItem,
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Entry</span>
                </button>
              </div>
              {activeCv[field].map((item, idx) => (
                <div key={item.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Role / Title"
                      value={item.role}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p[field]];
                          next[idx] = { ...next[idx], role: e.target.value };
                          return { ...p, [field]: next };
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Organization"
                      value={item.company}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p[field]];
                          next[idx] = { ...next[idx], company: e.target.value };
                          return { ...p, [field]: next };
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="Start (e.g. Jan 2024)"
                      value={item.startDate}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p[field]];
                          next[idx] = { ...next[idx], startDate: e.target.value };
                          return { ...p, [field]: next };
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="End (or Present)"
                      value={item.endDate}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p[field]];
                          next[idx] = { ...next[idx], endDate: e.target.value };
                          return { ...p, [field]: next };
                        })
                      }
                      className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <textarea
                    rows={2}
                    placeholder="Key responsibilities and measurable achievements..."
                    value={item.highlights}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p[field]];
                        next[idx] = { ...next[idx], highlights: e.target.value };
                        return { ...p, [field]: next };
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <div className="text-right">
                    <button
                      type="button"
                      onClick={() =>
                        updateCv((p) => ({
                          ...p,
                          [field]: p[field].filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-xs text-red-700 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}

          {/* Education */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Education</h2>
              <button
                type="button"
                onClick={() =>
                  updateCv((p) => ({
                    ...p,
                    education: [
                      ...p.education,
                      {
                        id: makeId('edu'),
                        institution: '',
                        degree: 'BSc',
                        field: '',
                        startYear: '',
                        endYear: '',
                        gpa: '',
                      } as CVEducationItem,
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Education</span>
              </button>
            </div>
            {activeCv.education.map((edu, idx) => (
              <div key={edu.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="University (e.g. Addis Ababa University)"
                    value={edu.institution}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.education];
                        next[idx] = { ...next[idx], institution: e.target.value };
                        return { ...p, education: next };
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Degree (e.g. BSc, BA, MSc)"
                    value={edu.degree}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.education];
                        next[idx] = { ...next[idx], degree: e.target.value };
                        return { ...p, education: next };
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Field of Study"
                    value={edu.field}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.education];
                        next[idx] = { ...next[idx], field: e.target.value };
                        return { ...p, education: next };
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <div className="grid grid-cols-3 gap-1">
                    <input
                      type="text"
                      placeholder="Start"
                      value={edu.startYear}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p.education];
                          next[idx] = { ...next[idx], startYear: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="End"
                      value={edu.endYear}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p.education];
                          next[idx] = { ...next[idx], endYear: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                    <input
                      type="text"
                      placeholder="GPA"
                      value={edu.gpa || ''}
                      onChange={(e) =>
                        updateCv((p) => {
                          const next = [...p.education];
                          next[idx] = { ...next[idx], gpa: e.target.value };
                          return { ...p, education: next };
                        })
                      }
                      className="px-2 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>
                </div>
                <div className="text-right">
                  <button
                    type="button"
                    onClick={() =>
                      updateCv((p) => ({ ...p, education: p.education.filter((_, i) => i !== idx) }))
                    }
                    className="text-xs text-red-700 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Skills */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Skills</h2>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add skill (e.g. TypeScript, IFRS, AutoCAD)..."
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const trimmed = skillInput.trim();
                    if (trimmed && !activeCv.skills.includes(trimmed)) {
                      updateCv((p) => ({ ...p, skills: [...p.skills, trimmed] }));
                      setSkillInput('');
                    }
                  }
                }}
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = skillInput.trim();
                  if (trimmed && !activeCv.skills.includes(trimmed)) {
                    updateCv((p) => ({ ...p, skills: [...p.skills, trimmed] }));
                    setSkillInput('');
                  }
                }}
                className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {activeCv.skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() =>
                    updateCv((p) => ({ ...p, skills: p.skills.filter((s) => s !== skill) }))
                  }
                  className="px-2.5 py-1 bg-slate-100 border border-slate-200 rounded-md text-slate-800 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                >
                  {skill} ×
                </button>
              ))}
            </div>
          </div>

          {/* Projects, Certifications, Languages, References */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Projects</h2>
              <button
                type="button"
                onClick={() =>
                  updateCv((p) => ({
                    ...p,
                    projects: [...p.projects, { id: makeId('proj'), name: '', role: '', link: '', description: '' } as CVProjectItem],
                  }))
                }
                className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                + Add Project
              </button>
            </div>
            {activeCv.projects.map((proj, idx) => (
              <div key={proj.id} className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Project Name"
                    value={proj.name}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.projects];
                        next[idx] = { ...next[idx], name: e.target.value };
                        return { ...p, projects: next };
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                  <input
                    type="text"
                    placeholder="Role / Stack"
                    value={proj.role}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.projects];
                        next[idx] = { ...next[idx], role: e.target.value };
                        return { ...p, projects: next };
                      })
                    }
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                  />
                </div>
                <textarea
                  rows={2}
                  placeholder="Project outcome..."
                  value={proj.description}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.projects];
                      next[idx] = { ...next[idx], description: e.target.value };
                      return { ...p, projects: next };
                    })
                  }
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                />
                <button
                  type="button"
                  onClick={() => updateCv((p) => ({ ...p, projects: p.projects.filter((_, i) => i !== idx) }))}
                  className="text-xs text-red-700 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Certifications</h2>
              <button
                type="button"
                onClick={() =>
                  updateCv((p) => ({
                    ...p,
                    certifications: [...p.certifications, { id: makeId('cert'), name: '', issuer: '', year: '' } as CVCertificationItem],
                  }))
                }
                className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                + Add Certification
              </button>
            </div>
            {activeCv.certifications.map((cert, idx) => (
              <div key={cert.id} className="grid grid-cols-3 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Certificate"
                  value={cert.name}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.certifications];
                      next[idx] = { ...next[idx], name: e.target.value };
                      return { ...p, certifications: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <input
                  type="text"
                  placeholder="Issuer"
                  value={cert.issuer}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.certifications];
                      next[idx] = { ...next[idx], issuer: e.target.value };
                      return { ...p, certifications: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <div className="flex gap-1">
                  <input
                    type="text"
                    placeholder="Year"
                    value={cert.year}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.certifications];
                        next[idx] = { ...next[idx], year: e.target.value };
                        return { ...p, certifications: next };
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={() => updateCv((p) => ({ ...p, certifications: p.certifications.filter((_, i) => i !== idx) }))}
                    className="text-xs text-red-700 px-1.5 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Languages</h2>
              <button
                type="button"
                onClick={() =>
                  updateCv((p) => ({
                    ...p,
                    languages: [...p.languages, { id: makeId('lang'), language: '', proficiency: 'Fluent' } as CVLanguageItem],
                  }))
                }
                className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                + Add Language
              </button>
            </div>
            {activeCv.languages.map((lang, idx) => (
              <div key={lang.id} className="grid grid-cols-2 gap-2 items-center">
                <input
                  type="text"
                  placeholder="Language"
                  value={lang.language}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.languages];
                      next[idx] = { ...next[idx], language: e.target.value };
                      return { ...p, languages: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                />
                <div className="flex gap-1">
                  <input
                    type="text"
                    placeholder="Proficiency"
                    value={lang.proficiency}
                    onChange={(e) =>
                      updateCv((p) => {
                        const next = [...p.languages];
                        next[idx] = { ...next[idx], proficiency: e.target.value };
                        return { ...p, languages: next };
                      })
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded"
                  />
                  <button
                    type="button"
                    onClick={() => updateCv((p) => ({ ...p, languages: p.languages.filter((_, i) => i !== idx) }))}
                    className="text-xs text-red-700 px-1.5 cursor-pointer"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">References</h2>
              <button
                type="button"
                onClick={() =>
                  updateCv((p) => ({
                    ...p,
                    references: [...p.references, { id: makeId('ref'), name: '', title: '', organization: '', contact: '' } as CVReferenceItem],
                  }))
                }
                className="text-xs font-medium text-blue-800 hover:underline cursor-pointer"
              >
                + Add Reference
              </button>
            </div>
            {activeCv.references.map((ref, idx) => (
              <div key={ref.id} className="grid grid-cols-2 gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                <input
                  type="text"
                  placeholder="Reference Name"
                  value={ref.name}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.references];
                      next[idx] = { ...next[idx], name: e.target.value };
                      return { ...p, references: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  placeholder="Title & Organization"
                  value={ref.organization}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.references];
                      next[idx] = { ...next[idx], organization: e.target.value };
                      return { ...p, references: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                />
                <input
                  type="text"
                  placeholder="Email or +251 Phone"
                  value={ref.contact}
                  onChange={(e) =>
                    updateCv((p) => {
                      const next = [...p.references];
                      next[idx] = { ...next[idx], contact: e.target.value };
                      return { ...p, references: next };
                    })
                  }
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white col-span-2"
                />
                <button
                  type="button"
                  onClick={() => updateCv((p) => ({ ...p, references: p.references.filter((_, i) => i !== idx) }))}
                  className="text-xs text-red-700 text-left hover:underline cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Live A4 Paper Preview */}
        <div className="lg:col-span-6 lg:sticky lg:top-20">
          <div
            id="cv-a4-print-area"
            className="bg-white border border-slate-300 shadow-sm rounded-lg p-8 min-h-[780px] space-y-5 text-slate-900"
          >
            {/* A4 Header */}
            <div className={`pb-4 border-b-2 ${activeCv.template === 'modern' ? 'border-blue-800' : 'border-slate-900'}`}>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {activeCv.personalInfo.fullName || 'Your Full Name'}
              </h2>
              {activeCv.personalInfo.headline && (
                <p className={`text-sm font-medium mt-0.5 ${activeCv.template === 'modern' ? 'text-blue-800' : 'text-slate-700'}`}>
                  {activeCv.personalInfo.headline}
                </p>
              )}
              <p className="text-xs text-slate-600 mt-2">
                {[
                  activeCv.personalInfo.email,
                  activeCv.personalInfo.phone,
                  activeCv.personalInfo.city,
                  activeCv.personalInfo.linkedin,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'email@example.et · +251 9X XXX XXXX · Addis Ababa'}
              </p>
            </div>

            {order.map((sec) => {
              if (sec === 'summary' && activeCv.summary.trim()) {
                return (
                  <div key={sec} className="space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Professional Summary
                    </h3>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">{activeCv.summary}</p>
                  </div>
                );
              }
              if (sec === 'experience' && activeCv.experience.length > 0) {
                return (
                  <div key={sec} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Work Experience
                    </h3>
                    {activeCv.experience.map((exp) => (
                      <div key={exp.id} className="text-xs space-y-0.5">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>{exp.role || 'Role'} — {exp.company || 'Company'}</span>
                          <span className="text-slate-500 font-normal">{exp.startDate} – {exp.endDate || 'Present'}</span>
                        </div>
                        {exp.highlights && <p className="text-slate-700 whitespace-pre-line">{exp.highlights}</p>}
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'internships' && activeCv.internships.length > 0) {
                return (
                  <div key={sec} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Internships
                    </h3>
                    {activeCv.internships.map((intern) => (
                      <div key={intern.id} className="text-xs space-y-0.5">
                        <div className="flex justify-between font-semibold text-slate-900">
                          <span>{intern.role} — {intern.company}</span>
                          <span className="text-slate-500 font-normal">{intern.startDate} – {intern.endDate}</span>
                        </div>
                        {intern.highlights && <p className="text-slate-700">{intern.highlights}</p>}
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'education' && activeCv.education.length > 0) {
                return (
                  <div key={sec} className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Education
                    </h3>
                    {activeCv.education.map((edu) => (
                      <div key={edu.id} className="text-xs flex justify-between">
                        <div>
                          <p className="font-semibold text-slate-900">{edu.degree} in {edu.field}</p>
                          <p className="text-slate-600">{edu.institution}{edu.gpa ? ` · GPA ${edu.gpa}` : ''}</p>
                        </div>
                        <span className="text-slate-500">{edu.startYear} – {edu.endYear}</span>
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'skills' && activeCv.skills.length > 0) {
                return (
                  <div key={sec} className="space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Skills
                    </h3>
                    <p className="text-xs text-slate-700">{activeCv.skills.join(' · ')}</p>
                  </div>
                );
              }
              if (sec === 'projects' && activeCv.projects.length > 0) {
                return (
                  <div key={sec} className="space-y-1.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Projects
                    </h3>
                    {activeCv.projects.map((p) => (
                      <div key={p.id} className="text-xs">
                        <p className="font-semibold text-slate-900">{p.name} {p.role ? `(${p.role})` : ''}</p>
                        <p className="text-slate-700">{p.description}</p>
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec === 'certifications' && activeCv.certifications.length > 0) {
                return (
                  <div key={sec} className="space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Certifications
                    </h3>
                    {activeCv.certifications.map((c) => (
                      <p key={c.id} className="text-xs text-slate-700">{c.name} — {c.issuer} ({c.year})</p>
                    ))}
                  </div>
                );
              }
              if (sec === 'languages' && activeCv.languages.length > 0) {
                return (
                  <div key={sec} className="space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      Languages
                    </h3>
                    <p className="text-xs text-slate-700">
                      {activeCv.languages.map((l) => `${l.language} (${l.proficiency})`).join(' · ')}
                    </p>
                  </div>
                );
              }
              if (sec === 'references' && activeCv.references.length > 0) {
                return (
                  <div key={sec} className="space-y-1">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 border-b border-slate-200 pb-1">
                      References
                    </h3>
                    {activeCv.references.map((r) => (
                      <p key={r.id} className="text-xs text-slate-700">
                        {r.name} — {r.organization} · {r.contact}
                      </p>
                    ))}
                  </div>
                );
              }
              return null;
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
