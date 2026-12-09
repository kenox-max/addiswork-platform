import React, { useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, Search, SlidersHorizontal } from 'lucide-react';
import type { JobListing, SavedJob } from '../types/platform.ts';
import {
  EMPLOYMENT_TYPES,
  ETHIOPIAN_CITIES,
  EXPERIENCE_LEVELS,
  JOB_CATEGORIES,
  formatEtb,
} from '../lib/validation.ts';

interface JobsPageProps {
  jobs: JobListing[];
  loading: boolean;
  savedJobs: SavedJob[];
  initialKeyword?: string;
  initialCity?: string;
  onSelectJob: (jobId: string) => void;
  onToggleSave: (job: JobListing) => Promise<void>;
}

const PAGE_SIZE = 9;

export function JobsPage({
  jobs,
  loading,
  savedJobs,
  initialKeyword = '',
  initialCity = '',
  onSelectJob,
  onToggleSave,
}: JobsPageProps) {
  const [keyword, setKeyword] = useState(initialKeyword);
  const [city, setCity] = useState(initialCity);
  const [category, setCategory] = useState('');
  const [experience, setExperience] = useState('');
  const [employmentType, setEmploymentType] = useState('');
  const [minSalary, setMinSalary] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'salary_desc' | 'deadline'>('newest');
  const [page, setPage] = useState(1);

  const savedSet = useMemo(() => new Set(savedJobs.map((s) => s.jobId)), [savedJobs]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const minSalNum = Number(minSalary) || 0;

    const list = jobs.filter((job) => {
      if (q) {
        const hay = `${job.title} ${job.companyName} ${job.description} ${(job.skills || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (city && job.city !== city) return false;
      if (category && job.category !== category) return false;
      if (experience && job.experienceLevel !== experience) return false;
      if (employmentType && job.employmentType !== employmentType) return false;
      if (minSalNum > 0 && (job.salaryMax || job.salaryMin || 0) < minSalNum) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      if (sortBy === 'salary_desc') {
        return (b.salaryMax || b.salaryMin || 0) - (a.salaryMax || a.salaryMin || 0);
      }
      if (sortBy === 'deadline') {
        return (a.deadline || '').localeCompare(b.deadline || '');
      }
      const ta = a.createdAt?.toMillis?.() || 0;
      const tb = b.createdAt?.toMillis?.() || 0;
      return tb - ta;
    });
  }, [jobs, keyword, city, category, experience, employmentType, minSalary, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const resetFilters = () => {
    setKeyword('');
    setCity('');
    setCategory('');
    setExperience('');
    setEmploymentType('');
    setMinSalary('');
    setPage(1);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Ethiopian Job Directory</h1>
          <p className="text-sm text-slate-600 mt-1">
            Search {filtered.length} approved opportunities across cities, NGOs, and private enterprises.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-600">Sort:</label>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'salary_desc' | 'deadline')}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="newest">Featured & Newest</option>
            <option value="salary_desc">Highest Salary (ETB)</option>
            <option value="deadline">Closing Soon</option>
          </select>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 flex items-center gap-2 px-3 border border-slate-300 rounded-lg bg-white">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                setPage(1);
              }}
              placeholder="Title, company, or skill..."
              className="w-full py-2 text-sm focus:outline-none"
            />
          </div>

          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
            aria-label="City filter"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Cities</option>
            {ETHIOPIAN_CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            aria-label="Category filter"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Categories</option>
            {JOB_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            value={experience}
            onChange={(e) => {
              setExperience(e.target.value);
              setPage(1);
            }}
            aria-label="Experience filter"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Experience</option>
            {EXPERIENCE_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>{lvl}</option>
            ))}
          </select>

          <select
            value={employmentType}
            onChange={(e) => {
              setEmploymentType(e.target.value);
              setPage(1);
            }}
            aria-label="Employment type filter"
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="">Any Type</option>
            {EMPLOYMENT_TYPES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-600">Minimum Salary (ETB):</span>
            <input
              type="number"
              min={0}
              step={5000}
              value={minSalary}
              onChange={(e) => {
                setMinSalary(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 20000"
              className="w-28 px-2.5 py-1 border border-slate-300 rounded-md text-xs font-mono"
            />
          </div>
          {(keyword || city || category || experience || employmentType || minSalary) && (
            <button
              type="button"
              onClick={resetFilters}
              className="text-blue-800 hover:underline font-medium cursor-pointer"
            >
              Reset all filters
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="bg-white border border-slate-200 rounded-xl h-48 animate-pulse" />
          ))}
        </div>
      ) : paginated.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-base font-semibold text-slate-900">No jobs match your filters</p>
          <p className="text-sm text-slate-600">
            Try clearing a city or category filter to view more Ethiopian openings.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
          >
            Show All Jobs
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginated.map((job) => {
            const isSaved = savedSet.has(job.id);
            return (
              <div
                key={job.id}
                className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-slate-700 truncate">{job.companyName}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {job.isFeatured && <span className="text-blue-800 font-semibold">Featured</span>}
                      {job.companyVerified && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectJob(job.id)}
                    className="text-left text-base font-semibold text-slate-900 hover:text-blue-800 transition-colors line-clamp-2 cursor-pointer"
                  >
                    {job.title}
                  </button>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{job.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.city}</span>
                    <span aria-hidden="true">·</span>
                    <span>{job.experienceLevel}</span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {job.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <p className="font-mono font-medium text-slate-900 tabular-nums">
                      {job.salaryMin ? `${formatEtb(job.salaryMin)} - ${formatEtb(job.salaryMax || job.salaryMin)}` : 'Negotiable'}
                    </p>
                    <p className="text-slate-500 tabular-nums">Deadline {job.deadline}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleSave(job)}
                      aria-label={isSaved ? 'Remove saved job' : 'Save job'}
                      className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                        isSaved
                          ? 'border-blue-300 bg-blue-50 text-blue-800'
                          : 'border-slate-200 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" fill={isSaved ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectJob(job.id)}
                      className="px-3.5 py-2 text-xs font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      View & Apply
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-4">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg disabled:opacity-40 bg-white cursor-pointer"
          >
            Previous
          </button>
          <span className="text-xs text-slate-600 tabular-nums px-2">
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg disabled:opacity-40 bg-white cursor-pointer"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
