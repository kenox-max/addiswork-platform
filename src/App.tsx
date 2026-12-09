import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ToastProvider, useToast } from './context/ToastContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initTelegramMiniApp } from './lib/telegram-webapp.ts';
import { Navbar, type AppRoute } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { JobsPage } from './pages/JobsPage.tsx';
import { JobDetailPage } from './pages/JobDetailPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { CVBuilderPage } from './pages/CVBuilderPage.tsx';
import { TrackerPage } from './pages/TrackerPage.tsx';
import { SeekerDashboard } from './pages/SeekerDashboard.tsx';
import { EmployerDashboard } from './pages/EmployerDashboard.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { AboutPage, ContactPage, LegalPage, PricingPage } from './pages/PublicInfoPages.tsx';
import {
  DEFAULT_PLANS,
  DEFAULT_PLATFORM_SETTINGS,
  fetchApplicantApplications,
  fetchApprovedJobs,
  fetchNotifications,
  fetchPlans,
  fetchPlatformSettings,
  fetchSavedJobs,
  fetchTrackedApplications,
  fetchUserCVs,
  toggleSaveJob,
} from './lib/firestore-service.ts';
import type {
  CandidateCV,
  JobApplication,
  JobListing,
  NotificationItem,
  PlatformSettings,
  SavedJob,
  SubscriptionPlan,
  TrackedApplication,
} from './types/platform.ts';

function PlatformShell() {
  const { user, profile, authReady, isAdmin, needsOnboarding } = useAuth();
  const { showToast } = useToast();

  const [route, setRoute] = useState<AppRoute>('landing');
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [searchPrefill, setSearchPrefill] = useState<{ keyword: string; city: string }>({
    keyword: '',
    city: '',
  });

  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [plans, setPlans] = useState<SubscriptionPlan[]>(DEFAULT_PLANS);
  const [jobs, setJobs] = useState<JobListing[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);

  const [userCVs, setUserCVs] = useState<CandidateCV[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [trackedExternal, setTrackedExternal] = useState<TrackedApplication[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadPublicData = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const [s, p, j] = await Promise.all([
        fetchPlatformSettings(),
        fetchPlans(),
        fetchApprovedJobs(),
      ]);
      setSettings(s);
      setPlans(p);
      setJobs(j);
    } catch (err) {
      console.error('Public data load error:', err);
    } finally {
      setLoadingJobs(false);
    }
  }, []);

  const loadUserWorkspace = useCallback(async () => {
    if (!authReady || !user || !user.emailVerified) {
      setUserCVs([]);
      setSavedJobs([]);
      setApplications([]);
      setTrackedExternal([]);
      setNotifications([]);
      return;
    }
    try {
      const [cvs, saved, apps, ext, notifs] = await Promise.all([
        fetchUserCVs(user.uid),
        fetchSavedJobs(user.uid),
        fetchApplicantApplications(user.uid),
        fetchTrackedApplications(user.uid),
        fetchNotifications(user.uid),
      ]);
      setUserCVs(cvs);
      setSavedJobs(saved);
      setApplications(apps);
      setTrackedExternal(ext);
      setNotifications(notifs);
    } catch (err) {
      console.error('User workspace load error:', err);
    }
  }, [authReady, user]);

  useEffect(() => {
    initTelegramMiniApp();
    void loadPublicData();
  }, [loadPublicData]);

  useEffect(() => {
    void loadUserWorkspace();
  }, [loadUserWorkspace]);

  const navigate = (target: AppRoute) => {
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectJob = (jobId: string) => {
    setSelectedJobId(jobId);
    navigate('job_detail');
  };

  const handleSearchFromHero = (keyword: string, city: string) => {
    setSearchPrefill({ keyword, city });
    navigate('jobs');
  };

  const handleToggleSave = async (job: JobListing) => {
    if (!user) {
      navigate('login');
      return;
    }
    if (!user.emailVerified) {
      showToast('Please verify your email first', 'error');
      return;
    }
    const currentlySaved = savedJobs.some((s) => s.jobId === job.id);
    const nowSaved = await toggleSaveJob(user.uid, job, currentlySaved);
    await loadUserWorkspace();
    showToast(nowSaved ? 'Job saved to your dashboard' : 'Removed from saved jobs', 'info');
  };

  const activeJob = jobs.find((j) => j.id === selectedJobId) || null;
  const existingAppForJob = applications.find((a) => a.jobId === selectedJobId);
  const isJobSaved = savedJobs.some((s) => s.jobId === selectedJobId);

  // If newly signed-in user needs onboarding or unverified email prompt
  const effectiveRoute: AppRoute =
    needsOnboarding || (user && !user.emailVerified)
      ? 'login'
      : route;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Navbar platformName={settings.platformName} route={effectiveRoute} onNavigate={navigate} />

      <main className="flex-1">
        {effectiveRoute === 'landing' && (
          <LandingPage
            platformName={settings.platformName}
            jobs={jobs}
            loadingJobs={loadingJobs}
            onSearchJobs={handleSearchFromHero}
            onSelectJob={handleSelectJob}
            onNavigate={navigate}
          />
        )}

        {effectiveRoute === 'jobs' && (
          <JobsPage
            jobs={jobs}
            loading={loadingJobs}
            savedJobs={savedJobs}
            initialKeyword={searchPrefill.keyword}
            initialCity={searchPrefill.city}
            onSelectJob={handleSelectJob}
            onToggleSave={handleToggleSave}
          />
        )}

        {effectiveRoute === 'job_detail' && (
          <JobDetailPage
            job={activeJob}
            userCVs={userCVs}
            existingApplication={existingAppForJob}
            isSaved={isJobSaved}
            onToggleSave={handleToggleSave}
            onApplied={loadUserWorkspace}
            onBack={() => navigate('jobs')}
            onNavigate={navigate}
          />
        )}

        {(effectiveRoute === 'login' || effectiveRoute === 'register') && (
          <AuthPage mode={effectiveRoute === 'register' ? 'register' : 'login'} onNavigate={navigate} />
        )}

        {effectiveRoute === 'cv_builder' && (
          <CVBuilderPage cvs={userCVs} onRefreshCVs={loadUserWorkspace} onNavigate={navigate} />
        )}

        {effectiveRoute === 'tracker' && (
          <TrackerPage
            applications={applications}
            trackedExternal={trackedExternal}
            onRefresh={loadUserWorkspace}
            onNavigate={navigate}
          />
        )}

        {effectiveRoute === 'seeker_dashboard' && (
          user && profile ? (
            <SeekerDashboard
              jobs={jobs}
              savedJobs={savedJobs}
              applications={applications}
              cvs={userCVs}
              notifications={notifications}
              settings={settings}
              onSelectJob={handleSelectJob}
              onToggleSave={handleToggleSave}
              onRefreshAll={loadUserWorkspace}
              onNavigate={navigate}
            />
          ) : (
            <AuthPage mode="login" onNavigate={navigate} />
          )
        )}

        {effectiveRoute === 'employer_dashboard' && (
          user && (profile?.role === 'employer' || isAdmin) ? (
            <EmployerDashboard
              settings={settings}
              onRefreshPublicJobs={loadPublicData}
              onNavigate={navigate}
            />
          ) : (
            <AuthPage mode="login" onNavigate={navigate} />
          )
        )}

        {effectiveRoute === 'admin_dashboard' && (
          <AdminDashboard
            settings={settings}
            plans={plans}
            onRefreshGlobal={loadPublicData}
          />
        )}

        {effectiveRoute === 'pricing' && (
          <PricingPage plans={plans} settings={settings} onNavigate={navigate} />
        )}

        {effectiveRoute === 'about' && <AboutPage platformName={settings.platformName} />}
        {effectiveRoute === 'contact' && <ContactPage settings={settings} />}
        {effectiveRoute === 'privacy' && <LegalPage type="privacy" platformName={settings.platformName} />}
        {effectiveRoute === 'terms' && <LegalPage type="terms" platformName={settings.platformName} />}
      </main>

      <Footer
        platformName={settings.platformName}
        contactEmail={settings.contactEmail}
        onNavigate={navigate}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <PlatformShell />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
