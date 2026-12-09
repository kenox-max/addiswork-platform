import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ExternalLink,
  Flag,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { CandidateCV, JobApplication, JobListing } from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { submitJobApplication, submitJobReport, makeId } from '../lib/firestore-service.ts';
import { REPORT_REASONS, formatEtb, isSafeHttpUrl } from '../lib/validation.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface JobDetailPageProps {
  job: JobListing | null;
  userCVs: CandidateCV[];
  existingApplication?: JobApplication;
  isSaved: boolean;
  onToggleSave: (job: JobListing) => Promise<void>;
  onApplied: () => Promise<void>;
  onBack: () => void;
  onNavigate: (route: AppRoute) => void;
}

export function JobDetailPage({
  job,
  userCVs,
  existingApplication,
  isSaved,
  onToggleSave,
  onApplied,
  onBack,
  onNavigate,
}: JobDetailPageProps) {
  const { user, profile, getIdToken } = useAuth();
  const { showToast } = useToast();

  const [showApplyModal, setShowApplyModal] = useState(false);
  const [selectedCvId, setSelectedCvId] = useState(userCVs[0]?.id || '');
  const [uploadedPdfName, setUploadedPdfName] = useState('');
  const [uploadedPdfDataUrl, setUploadedPdfDataUrl] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [answers, setAnswers] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [aiDrafting, setAiDrafting] = useState(false);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState<'fake_job' | 'payment_scam' | 'misleading' | 'suspicious_employer' | 'expired'>('fake_job');
  const [reportDetails, setReportDetails] = useState('');
  const [reporting, setReporting] = useState(false);

  if (!job) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-slate-900">Job listing not found</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg cursor-pointer"
        >
          Back to Jobs
        </button>
      </div>
    );
  }

  const handlePdfUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      showToast('Only PDF files are accepted for CV upload', 'error');
      return;
    }
    if (file.size > 300 * 1024) {
      showToast('PDF must be under 300 KB (or use your saved CV Builder profile)', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPdfName(file.name);
        setUploadedPdfDataUrl(reader.result);
        showToast('PDF CV attached', 'success');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAiCoverLetter = async () => {
    const cv = userCVs.find((c) => c.id === selectedCvId) || userCVs[0];
    if (!cv) {
      showToast('Create a CV in the CV Builder first so AI uses your real background', 'info');
      return;
    }
    setAiDrafting(true);
    try {
      const token = await getIdToken();
      const resp = await fetch('/api/ai/cv-assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: 'generate_cover_letter',
          cvData: {
            personalInfo: {
              fullName: cv.personalInfo.fullName,
              headline: cv.personalInfo.headline,
              city: cv.personalInfo.city,
            },
            summary: cv.summary,
            skills: cv.skills,
            experience: cv.experience.map((ex) => ({
              company: ex.company,
              role: ex.role,
              startDate: ex.startDate,
              endDate: ex.endDate,
              highlights: ex.highlights,
            })),
            education: cv.education.map((ed) => ({
              institution: ed.institution,
              degree: ed.degree,
              field: ed.field,
            })),
          },
          targetJob: {
            title: job.title,
            companyName: job.companyName,
            requirements: job.requirements || job.description,
            skills: job.skills || [],
          },
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI generation failed');
      setCoverLetter(data.resultText || '');
      showToast('Tailored cover letter drafted from your CV facts', 'success');
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : 'Unable to draft cover letter', 'error');
    } finally {
      setAiDrafting(false);
    }
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) {
      onNavigate('login');
      return;
    }
    if (!user.emailVerified) {
      showToast('Please verify your email address before applying', 'error');
      return;
    }
    const chosenCv = userCVs.find((c) => c.id === selectedCvId);
    if (!chosenCv && !uploadedPdfDataUrl) {
      showToast('Select a saved CV or upload a PDF CV to apply', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const cvSummaryText = chosenCv
        ? `${chosenCv.personalInfo.fullName} — ${chosenCv.personalInfo.headline}\nSummary: ${chosenCv.summary}\nSkills: ${chosenCv.skills.join(', ')}\nExperience: ${chosenCv.experience.map((ex) => `${ex.role} at ${ex.company} (${ex.startDate}-${ex.endDate})`).join(' | ')}`
        : undefined;

      await submitJobApplication({
        jobId: job.id,
        jobTitle: job.title,
        companyId: job.companyId,
        companyName: job.companyName,
        employerId: job.employerId,
        applicantId: user.uid,
        applicantName: profile.fullName,
        applicantEmail: profile.email,
        applicantPhone: profile.phone || '',
        cvId: chosenCv?.id,
        cvTitle: chosenCv?.title,
        cvSummaryText,
        uploadedCvName: uploadedPdfName || undefined,
        uploadedCvDataUrl: uploadedPdfDataUrl || undefined,
        coverLetter: coverLetter.trim(),
        answers: (job.questions || []).map((q, i) => `${q}: ${answers[i] || ''}`),
        status: 'Submitted',
        deadline: job.deadline,
      });

      showToast('Application submitted', 'success', `Your application to ${job.companyName} is recorded.`);
      setShowApplyModal(false);
      await onApplied();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to submit application', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNavigate('login');
      return;
    }
    if (reportDetails.trim().length < 5) {
      showToast('Please provide brief details about your report', 'error');
      return;
    }
    setReporting(true);
    try {
      await submitJobReport({
        id: makeId('rep'),
        jobId: job.id,
        jobTitle: job.title,
        companyName: job.companyName,
        reporterId: user.uid,
        reason: reportReason,
        details: reportDetails.trim(),
        status: 'open',
      });
      showToast('Report submitted for moderation review', 'success');
      setShowReportModal(false);
      setReportDetails('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not submit report', 'error');
    } finally {
      setReporting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to all jobs</span>
      </button>

      {job.suspiciousFlag && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-900">
            <p className="font-semibold">Safety Advisory</p>
            <p className="mt-0.5">
              Automated review flagged potential risk indicators ({job.suspiciousReason}). Never pay registration or processing fees.
            </p>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-200">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span className="font-semibold text-slate-900">{job.companyName}</span>
              {job.companyVerified ? (
                <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Verified Employer
                </span>
              ) : (
                <span className="text-xs text-slate-500">Unverified Employer</span>
              )}
              <span aria-hidden="true">·</span>
              <span>{job.category}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{job.title}</h1>

            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600">
              <span>{job.city}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{job.workMode}</span>
              <span aria-hidden="true">·</span>
              <span>{job.employmentType}</span>
              <span aria-hidden="true">·</span>
              <span>{job.experienceLevel}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{job.vacancies} {job.vacancies === 1 ? 'vacancy' : 'vacancies'}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
            {existingApplication ? (
              <div className="px-4 py-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-sm font-medium text-emerald-800 text-center">
                Applied · Status: {existingApplication.status}
              </div>
            ) : job.applicationMethod === 'external' && isSafeHttpUrl(job.externalUrl) ? (
              <a
                href={job.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 inline-flex items-center justify-center gap-2"
              >
                <span>Apply on Employer Site</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    onNavigate('login');
                    return;
                  }
                  setShowApplyModal(true);
                }}
                className="px-6 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 transition-colors cursor-pointer"
              >
                Apply Now
              </button>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onToggleSave(job)}
                className="flex-1 px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" fill={isSaved ? 'currentColor' : 'none'} />
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    onNavigate('login');
                    return;
                  }
                  setShowReportModal(true);
                }}
                className="px-3.5 py-2 text-xs font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-red-50 hover:text-red-700 hover:border-red-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
            </div>
          </div>
        </div>

        {/* Key Specs Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-200 text-sm">
          <div>
            <p className="text-xs text-slate-500">Salary Range</p>
            <p className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
              {job.salaryMin ? `${formatEtb(job.salaryMin)} - ${formatEtb(job.salaryMax || job.salaryMin)}` : 'Negotiable'}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Education</p>
            <p className="font-medium text-slate-900 mt-0.5">{job.educationLevel || 'Bachelor Degree'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Application Deadline</p>
            <p className="font-mono font-medium text-slate-900 mt-0.5 tabular-nums">{job.deadline}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Application Method</p>
            <p className="font-medium text-slate-900 mt-0.5 capitalize">{job.applicationMethod}</p>
          </div>
        </div>

        {/* Narrative Sections */}
        <div className="space-y-6 text-sm text-slate-700 leading-relaxed max-w-3xl">
          <div>
            <h2 className="text-base font-bold text-slate-900 mb-2">Role Overview</h2>
            <p className="whitespace-pre-line">{job.description}</p>
          </div>

          {job.responsibilities && (
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-2">Key Responsibilities</h2>
              <p className="whitespace-pre-line">{job.responsibilities}</p>
            </div>
          )}

          {job.requirements && (
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-2">Requirements</h2>
              <p className="whitespace-pre-line">{job.requirements}</p>
            </div>
          )}

          {job.qualifications && (
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-2">Qualifications</h2>
              <p className="whitespace-pre-line">{job.qualifications}</p>
            </div>
          )}

          {job.skills && job.skills.length > 0 && (
            <div>
              <h2 className="text-base font-bold text-slate-900 mb-2">Required Skills</h2>
              <p className="text-slate-700">{job.skills.join(' · ')}</p>
            </div>
          )}
        </div>
      </div>

      {/* Application Modal */}
      {showApplyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Apply for {job.title}</h2>
                <p className="text-xs text-slate-600 mt-0.5">{job.companyName} · {job.city}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowApplyModal(false)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmitApplication} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Use Saved CV from Builder</label>
                  <button
                    type="button"
                    onClick={() => onNavigate('cv_builder')}
                    className="text-xs text-blue-800 hover:underline cursor-pointer"
                  >
                    Open CV Builder
                  </button>
                </div>
                {userCVs.length > 0 ? (
                  <select
                    value={selectedCvId}
                    onChange={(e) => setSelectedCvId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">-- Do not attach saved CV --</option>
                    {userCVs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.completenessScore}% complete)
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-xs text-slate-500 p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                    No saved CV drafts yet. You can upload a PDF CV below or create one in CV Builder.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Or Upload PDF CV (max 300 KB)
                </label>
                <label className="flex items-center gap-2 px-3 py-2.5 border border-dashed border-slate-300 rounded-lg text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                  <Upload className="w-4 h-4 text-slate-500" />
                  <span>{uploadedPdfName || 'Choose PDF file...'}</span>
                  <input type="file" accept="application/pdf,.pdf" onChange={handlePdfUpload} className="hidden" />
                </label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Cover Letter</label>
                  <button
                    type="button"
                    disabled={aiDrafting}
                    onClick={handleAiCoverLetter}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-800 hover:underline cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{aiDrafting ? 'Drafting...' : 'Draft from my CV'}</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  required
                  value={coverLetter}
                  onChange={(e) => setCoverLetter(e.target.value)}
                  placeholder="Introduce your relevant experience and motivation for this role..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>

              {(job.questions || []).map((q, idx) => (
                <div key={q}>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{q}</label>
                  <input
                    type="text"
                    required
                    value={answers[idx] || ''}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              ))}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowApplyModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Scam Modal */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Report Suspicious Job</h2>
            <p className="text-xs text-slate-600">
              Help keep Ethiopian job seekers safe. Our moderation team reviews every report.
            </p>
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value as typeof reportReason)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {REPORT_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
                <textarea
                  rows={3}
                  required
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe what seemed fraudulent, inaccurate, or expired..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reporting}
                  className="px-4 py-2 text-sm font-medium bg-red-700 text-white rounded-lg hover:bg-red-800 cursor-pointer"
                >
                  {reporting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
