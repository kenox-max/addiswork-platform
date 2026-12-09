import React, { useState } from 'react';
import { ShieldCheck, Mail, ArrowRight, RefreshCw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { ETHIOPIAN_CITIES, normalizeEthiopianPhone, registerSchema } from '../lib/validation.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface AuthPageProps {
  mode: 'login' | 'register';
  onNavigate: (route: AppRoute) => void;
}

export function AuthPage({ mode, onNavigate }: AuthPageProps) {
  const {
    user,
    profile,
    isAdmin,
    needsOnboarding,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    completeOnboarding,
    resetPassword,
    resendVerification,
    refreshProfile,
    logout,
  } = useAuth();
  const { showToast } = useToast();

  const [view, setView] = useState<'login' | 'register' | 'reset'>(mode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'job_seeker' | 'employer'>('job_seeker');
  const [city, setCity] = useState<string>('Addis Ababa');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const redirectAfterAuth = () => {
    if (isAdmin) {
      onNavigate('admin_dashboard');
    } else if (profile?.role === 'employer') {
      onNavigate('employer_dashboard');
    } else {
      onNavigate('seeker_dashboard');
    }
  };

  // Unverified email user screen
  if (user && !user.emailVerified) {
    return (
      <div className="max-w-md mx-auto my-16 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Mail className="w-5 h-5 text-amber-700" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Verify your email address</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            We sent a verification link to <span className="font-medium text-slate-900">{user.email}</span>. Click the link in your inbox, then refresh below to activate your account.
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await refreshProfile();
                  showToast('Account status checked', 'info');
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              I have verified my email
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await resendVerification();
                  showToast('Verification email resent', 'success');
                } catch (e: unknown) {
                  showToast(e instanceof Error ? e.message : 'Failed to resend', 'error');
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="text-xs text-slate-500 hover:text-slate-800 pt-1"
            >
              Sign out and use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  // First-time onboarding after Google Sign-In if profile not yet saved
  if (needsOnboarding && user) {
    return (
      <div className="max-w-md mx-auto my-14 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Complete Your Profile</h1>
            <p className="text-sm text-slate-600 mt-1">
              Choose how you want to use AddisWork.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setRole('job_seeker')}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                role === 'job_seeker' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Job Seeker
            </button>
            <button
              type="button"
              onClick={() => setRole('employer')}
              className={`py-2 text-sm font-medium rounded-md transition-colors ${
                role === 'employer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Employer
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                type="text"
                value={fullName || user.displayName || ''}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                {ETHIOPIAN_CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ethiopian Phone (optional)</label>
              <input
                type="tel"
                placeholder="+2519XXXXXXXX or 09XXXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await completeOnboarding({
                  fullName: (fullName || user.displayName || 'AddisWork User').trim(),
                  role,
                  city,
                  phone: normalizeEthiopianPhone(phone),
                });
                showToast('Profile created', 'success');
                onNavigate(role === 'employer' ? 'employer_dashboard' : 'seeker_dashboard');
              } catch (e: unknown) {
                showToast(e instanceof Error ? e.message : 'Failed to save profile', 'error');
              } finally {
                setBusy(false);
              }
            }}
            className="w-full py-2.5 px-4 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900"
          >
            Continue to Dashboard
          </button>
        </div>
      </div>
    );
  }

  if (user && profile) {
    return (
      <div className="max-w-md mx-auto my-16 px-4">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-center">
          <h1 className="text-lg font-bold text-slate-900">Signed in as {profile.fullName}</h1>
          <p className="text-sm text-slate-600">{profile.email}</p>
          <div className="flex gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={redirectAfterAuth}
              className="px-4 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900"
            >
              Go to Dashboard
            </button>
            <button
              type="button"
              onClick={() => logout()}
              className="px-4 py-2 text-sm font-medium border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setBusy(true);
    try {
      await signInWithGoogle(view === 'register' ? role : undefined);
      showToast('Signed in successfully', 'success');
      onNavigate('jobs');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : 'Google Sign-In failed';
      if (msg.includes('unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setErrorMsg(
          `Firebase blocked this domain (${host}). Add "${host}" (without https://) to Firebase Console > Authentication > Settings > Authorized domains for project gen-lang-client-0868578748.`,
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      if (view === 'login') {
        await signInWithEmail(email.trim(), password);
        showToast('Welcome back', 'success');
        onNavigate('jobs');
      } else if (view === 'register') {
        const parsed = registerSchema.safeParse({
          fullName,
          email,
          password,
          phone,
          role,
          city,
        });
        if (!parsed.success) {
          setErrorMsg(parsed.error.issues[0]?.message || 'Check your inputs');
          setBusy(false);
          return;
        }
        await registerWithEmail({
          ...parsed.data,
          phone: normalizeEthiopianPhone(parsed.data.phone || ''),
        });
        showToast('Verification email sent', 'success', 'Please check your inbox to verify your email.');
      } else {
        await resetPassword(email.trim());
        showToast('Password reset link sent', 'success');
        setView('login');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      if (msg.includes('operation-not-allowed')) {
        setErrorMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). Please use Continue with Google below or enable Email/Password in Firebase Console.',
        );
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-12 px-4">
      <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-medium text-blue-800">
            <ShieldCheck className="w-4 h-4" />
            <span>Free account · No fee to browse or apply</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">
            {view === 'login'
              ? 'Sign in to AddisWork'
              : view === 'register'
                ? 'Create your Ethiopian career account'
                : 'Reset your password'}
          </h1>
        </div>

        {/* Google 1-Click Sign-In */}
        <div className="space-y-3">
          {view === 'register' && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setRole('job_seeker')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  role === 'job_seeker' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                I am a Job Seeker
              </button>
              <button
                type="button"
                onClick={() => setRole('employer')}
                className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                  role === 'employer' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                I am an Employer
              </button>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="w-full py-2.5 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue with Google</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="mx-3 text-xs text-slate-400">or use email</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {errorMsg && (
          <div className="p-3 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {view === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Abebe Kebede"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    {ETHIOPIAN_CITIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone (optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+251911223344"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.et"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          {view !== 'reset' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 transition-colors cursor-pointer disabled:opacity-60"
          >
            {busy
              ? 'Please wait...'
              : view === 'login'
                ? 'Sign In with Email'
                : view === 'register'
                  ? 'Create Free Account'
                  : 'Send Reset Link'}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
          {view === 'login' ? (
            <>
              <button type="button" onClick={() => setView('register')} className="hover:text-blue-800 font-medium cursor-pointer">
                Create an account
              </button>
              <button type="button" onClick={() => setView('reset')} className="hover:text-blue-800 cursor-pointer">
                Forgot password?
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setView('login')} className="hover:text-blue-800 font-medium cursor-pointer">
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
