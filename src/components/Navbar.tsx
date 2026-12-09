import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export type AppRoute =
  | 'landing'
  | 'jobs'
  | 'job_detail'
  | 'cv_builder'
  | 'tracker'
  | 'seeker_dashboard'
  | 'employer_dashboard'
  | 'admin_dashboard'
  | 'pricing'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'login'
  | 'register';

interface NavbarProps {
  platformName: string;
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

export function Navbar({ platformName, route, onNavigate }: NavbarProps) {
  const { user, profile, isAdmin } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const dashboardRoute: AppRoute = isAdmin
    ? 'admin_dashboard'
    : profile?.role === 'employer'
      ? 'employer_dashboard'
      : 'seeker_dashboard';

  const handleNav = (target: AppRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {platformName}
        </button>

        {/* Zone 2: 4-5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => handleNav('jobs')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer ${
              route === 'jobs' || route === 'job_detail' ? 'text-blue-800 font-semibold' : ''
            }`}
          >
            Find Jobs
          </button>
          <button
            type="button"
            onClick={() => handleNav('cv_builder')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer ${
              route === 'cv_builder' ? 'text-blue-800 font-semibold' : ''
            }`}
          >
            CV Builder
          </button>
          <button
            type="button"
            onClick={() => handleNav('tracker')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer ${
              route === 'tracker' ? 'text-blue-800 font-semibold' : ''
            }`}
          >
            Tracker
          </button>
          <button
            type="button"
            onClick={() => handleNav('pricing')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer ${
              route === 'pricing' ? 'text-blue-800 font-semibold' : ''
            }`}
          >
            Pricing
          </button>
          <button
            type="button"
            onClick={() => handleNav('about')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-slate-900 hover:underline underline-offset-4 cursor-pointer ${
              route === 'about' ? 'text-blue-800 font-semibold' : ''
            }`}
          >
            About
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() => handleNav(dashboardRoute)}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isAdmin ? 'Admin Console' : profile?.role === 'employer' ? 'Employer Hub' : 'Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('login')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-blue-800 rounded-lg hover:bg-blue-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 text-slate-700 hover:text-slate-900 rounded-lg border border-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 flex flex-col gap-1">
          {[
            { label: 'Find Jobs', target: 'jobs' as AppRoute },
            { label: 'CV Builder', target: 'cv_builder' as AppRoute },
            { label: 'Application Tracker', target: 'tracker' as AppRoute },
            { label: 'Pricing', target: 'pricing' as AppRoute },
            { label: 'About', target: 'about' as AppRoute },
            { label: 'Contact', target: 'contact' as AppRoute },
          ].map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => handleNav(item.target)}
              className="text-left px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-lg"
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav(user ? dashboardRoute : 'login')}
            className="mt-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-800 rounded-lg text-center"
          >
            {user ? 'Open Dashboard' : 'Sign In / Register'}
          </button>
        </div>
      )}
    </header>
  );
}
