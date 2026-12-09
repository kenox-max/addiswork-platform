import React from 'react';
import type { AppRoute } from './Navbar.tsx';

interface FooterProps {
  platformName: string;
  contactEmail: string;
  onNavigate: (route: AppRoute) => void;
}

export function Footer({ platformName, contactEmail, onNavigate }: FooterProps) {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="space-y-3">
          <p className="font-display text-lg font-bold text-white">{platformName}</p>
          <p className="text-sm text-slate-400 leading-relaxed">
            Connecting Ethiopian university graduates, experienced professionals, verified employers, and NGOs across Addis Ababa and regional hubs.
          </p>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-semibold text-white">For Job Seekers</p>
          <ul className="space-y-2 text-slate-400">
            <li>
              <button type="button" onClick={() => onNavigate('jobs')} className="hover:text-white cursor-pointer">
                Browse Verified Jobs
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('cv_builder')} className="hover:text-white cursor-pointer">
                A4 CV Builder & PDF
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('tracker')} className="hover:text-white cursor-pointer">
                Application Tracker
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-semibold text-white">For Employers</p>
          <ul className="space-y-2 text-slate-400">
            <li>
              <button type="button" onClick={() => onNavigate('register')} className="hover:text-white cursor-pointer">
                Employer Registration
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('pricing')} className="hover:text-white cursor-pointer">
                Recruiter Plans (ETB)
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('about')} className="hover:text-white cursor-pointer">
                Anti-Scam Verification
              </button>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5 text-sm">
          <p className="font-semibold text-white">Trust & Legal</p>
          <ul className="space-y-2 text-slate-400">
            <li>
              <button type="button" onClick={() => onNavigate('contact')} className="hover:text-white cursor-pointer">
                Contact Support
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-white cursor-pointer">
                Privacy Policy
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('terms')} className="hover:text-white cursor-pointer">
                Terms of Service
              </button>
            </li>
            <li className="text-xs text-slate-500 pt-1">{contactEmail}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {new Date().getFullYear()} {platformName} Ethiopia. All rights reserved.</p>
          <p>Never pay any registration or application fee to apply for jobs.</p>
        </div>
      </div>
    </footer>
  );
}
