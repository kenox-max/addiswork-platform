import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Search, ShieldCheck, Building2, FileText, Bell } from 'lucide-react';
import type { JobListing } from '../types/platform.ts';
import type { AppRoute } from '../components/Navbar.tsx';
import { ETHIOPIAN_CITIES, formatEtb } from '../lib/validation.ts';

interface LandingPageProps {
  platformName: string;
  jobs: JobListing[];
  loadingJobs: boolean;
  onSearchJobs: (keyword: string, city: string) => void;
  onSelectJob: (jobId: string) => void;
  onNavigate: (route: AppRoute) => void;
}

export function LandingPage({
  platformName,
  jobs,
  loadingJobs,
  onSearchJobs,
  onSelectJob,
  onNavigate,
}: LandingPageProps) {
  const [keyword, setKeyword] = useState('');
  const [city, setCity] = useState('');

  const featuredJobs = jobs.slice(0, 6);
  const verifiedCompaniesCount = new Set(
    jobs.filter((j) => j.companyVerified).map((j) => j.companyId),
  ).size;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearchJobs(keyword, city);
  };

  return (
    <div>
      {/* Hero Section */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
            <p className="text-sm font-medium text-blue-800">
              Verified Careers & Recruitment Across Ethiopia
            </p>
            <h1
              className="font-display font-bold tracking-tight text-slate-900 headline-balance"
              style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08 }}
            >
              Find legitimate jobs, build an A4 CV, and hire verified talent in Ethiopia.
            </h1>
            <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
              {platformName} connects university graduates, experienced specialists, NGOs, and Ethiopian enterprises with TIN-verified employers, structured CV tools, and instant Telegram job alerts.
            </p>

            {/* Primary Search Bar */}
            <form
              onSubmit={handleSubmit}
              className="bg-slate-50 border border-slate-200 rounded-xl p-2 flex flex-col sm:flex-row gap-2"
            >
              <div className="flex-1 flex items-center gap-2 px-3 bg-white border border-slate-200 rounded-lg">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Job title, skill, or company..."
                  className="w-full py-2.5 text-sm text-slate-900 focus:outline-none"
                />
              </div>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                aria-label="Filter by Ethiopian city"
                className="px-3 py-2.5 text-sm bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
              >
                <option value="">All Ethiopian Cities</option>
                {ETHIOPIAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <button
                type="submit"
                className="px-5 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Search Jobs
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-500">
              <span>Addis Ababa</span>
              <span aria-hidden="true">·</span>
              <span>Hawassa</span>
              <span aria-hidden="true">·</span>
              <span>Adama</span>
              <span aria-hidden="true">·</span>
              <span>Bahir Dar</span>
              <span aria-hidden="true">·</span>
              <span>Mekelle</span>
              <span aria-hidden="true">·</span>
              <span>Dire Dawa</span>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/hero_addis_workspace_1796469770662.jpg"
                alt="Ethiopian professionals collaborating in a sunlit modern office in Addis Ababa"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* 4-column Platform Metrics Strip */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 border border-slate-200 rounded-xl bg-slate-50 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{jobs.length}</p>
              <p className="text-xs text-slate-600 mt-1">Active moderated job listings</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{verifiedCompaniesCount}</p>
              <p className="text-xs text-slate-600 mt-1">Verified Ethiopian employers</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">4 Templates</p>
              <p className="text-xs text-slate-600 mt-1">A4 ATS-ready CV & PDF export</p>
            </div>
            <div className="p-5">
              <p className="text-2xl font-bold text-slate-900 tabular-nums">0 ETB</p>
              <p className="text-xs text-slate-600 mt-1">Cost for job seekers to browse & apply</p>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Approved Jobs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Latest Verified Opportunities</h2>
            <p className="text-sm text-slate-600 mt-1">
              Reviewed postings from Ethiopian companies, NGOs, and technology teams.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('jobs')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-800 hover:text-blue-900 whitespace-nowrap cursor-pointer"
          >
            <span>View all positions</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {loadingJobs ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white border border-slate-200 rounded-xl p-5 h-44 animate-pulse" />
            ))}
          </div>
        ) : featuredJobs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">No active job listings published yet</p>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Employers can register to submit job openings, or the platform administrator can initialize the starter Ethiopian job catalog from the Admin Console.
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="px-4 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
              >
                Post a Job
              </button>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Admin / Member Sign In
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {featuredJobs.map((job) => (
              <button
                key={job.id}
                type="button"
                onClick={() => onSelectJob(job.id)}
                className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="truncate font-medium text-slate-700">{job.companyName}</span>
                    {job.companyVerified && (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-semibold text-slate-900 line-clamp-2">
                    {job.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{job.city}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{job.workMode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.employmentType}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {job.salaryMin ? `${formatEtb(job.salaryMin)} - ${formatEtb(job.salaryMax || job.salaryMin)}` : 'Salary Negotiable'}
                  </span>
                  <span className="text-slate-500 tabular-nums">Due {job.deadline}</span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Capabilities Asymmetric Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
            <img
              src="/src/assets/images/ethiopian_engineering_team_1796469771645.jpg"
              alt="Ethiopian software engineers and analysts reviewing system architecture"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-blue-800">
                <ShieldCheck className="w-4 h-4" />
                <span>01. Anti-Scam & Employer Verification</span>
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                Every company verification badge requires TIN and business license review.
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Automated screening flags upfront-fee scams, while community reporting and admin moderation protect Ethiopian job seekers before applications are submitted.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('about')}
                className="text-sm font-medium text-blue-800 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Read our safety standards</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
            <img
              src="/src/assets/images/cv_editorial_desk_1796469772156.jpg"
              alt="Printed A4 executive CV on an oak desk beside a laptop"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 space-y-3 flex-1 flex flex-col justify-between">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-blue-800">
                <FileText className="w-4 h-4" />
                <span>02. A4 CV Builder & Application Tracker</span>
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                Build ATS-clean CVs, export print-ready A4 PDFs, and track every interview.
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Draft multiple CV versions for technical, graduate, or management roles, track both platform and external applications on a Kanban board, and subscribe to Telegram alerts.
              </p>
            </div>
            <div className="flex flex-wrap gap-4">
              <button
                type="button"
                onClick={() => onNavigate('cv_builder')}
                className="text-sm font-medium text-blue-800 hover:text-blue-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open CV Builder</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('tracker')}
                className="text-sm font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Open Tracker</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Dual Audience Action Band */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-8">
        <div className="bg-slate-900 text-white rounded-xl p-8 sm:p-10 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-medium text-blue-300">
              <Building2 className="w-4 h-4" />
              <span>Recruiting in Ethiopia?</span>
            </div>
            <h2 className="text-2xl font-bold">Launch verified hiring pipelines in minutes.</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Submit your company TIN verification, post open vacancies, screen applicants with custom questions, and manage shortlists from one workspace.
            </p>
          </div>
          <div className="flex flex-wrap md:justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-5 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors cursor-pointer"
            >
              Create Employer Account
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pricing')}
              className="px-5 py-2.5 text-sm font-medium border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              View ETB Pricing
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
