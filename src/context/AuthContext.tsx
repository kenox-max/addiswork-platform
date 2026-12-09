import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { ADMIN_BOOTSTRAP_EMAIL, auth, googleAuthProvider } from '../lib/firebase.ts';
import { createUserProfile, fetchUserProfile } from '../lib/firestore-service.ts';
import type { UserProfile, UserRole } from '../types/platform.ts';

interface RegisterInput {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
  role: 'job_seeker' | 'employer';
  city: string;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  loading: boolean;
  isAdmin: boolean;
  needsOnboarding: boolean;
  signInWithGoogle: (preferredRole?: 'job_seeker' | 'employer') => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (input: RegisterInput) => Promise<{ verificationSent: boolean }>;
  completeOnboarding: (data: { fullName: string; role: 'job_seeker' | 'employer'; city: string; phone?: string }) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pendingReg, setPendingReg] = useState<{
    fullName: string;
    role: 'job_seeker' | 'employer';
    city: string;
    phone?: string;
  } | null>(null);

  const loadOrBootstrapProfile = useCallback(
    async (firebaseUser: User, overrideRole?: 'job_seeker' | 'employer') => {
      if (!firebaseUser.emailVerified) {
        setProfile(null);
        return;
      }
      const existing = await fetchUserProfile(firebaseUser.uid);
      if (existing) {
        setProfile(existing);
        return;
      }

      const isBootstrapAdmin =
        firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
      const role: UserRole = isBootstrapAdmin
        ? 'admin'
        : overrideRole || pendingReg?.role || 'job_seeker';

      const newProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: pendingReg?.fullName || firebaseUser.displayName || 'AddisWork Member',
        phone: pendingReg?.phone || '',
        role,
        city: pendingReg?.city || 'Addis Ababa',
        headline: role === 'employer' ? 'Hiring Team' : 'Job Seeker',
        bio: '',
        skills: [],
        isPremium: isBootstrapAdmin,
      };
      await createUserProfile(newProfile);
      const created = await fetchUserProfile(firebaseUser.uid);
      setProfile(created);
      setPendingReg(null);
    },
    [pendingReg],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          await loadOrBootstrapProfile(firebaseUser);
        } catch (err) {
          console.error('Failed loading user profile:', err);
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
      setLoading(false);
    });
    return unsub;
  }, [loadOrBootstrapProfile]);

  const signInWithGoogle = async (preferredRole?: 'job_seeker' | 'employer') => {
    if (preferredRole) {
      setPendingReg({
        fullName: '',
        role: preferredRole,
        city: 'Addis Ababa',
      });
    }
    const cred = await signInWithPopup(auth, googleAuthProvider);
    await loadOrBootstrapProfile(cred.user, preferredRole);
  };

  const signInWithEmail = async (email: string, password: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    if (cred.user.emailVerified) {
      await loadOrBootstrapProfile(cred.user);
    }
  };

  const registerWithEmail = async (input: RegisterInput) => {
    setPendingReg({
      fullName: input.fullName,
      role: input.role,
      city: input.city,
      phone: input.phone,
    });
    const cred = await createUserWithEmailAndPassword(auth, input.email, input.password);
    await updateProfile(cred.user, { displayName: input.fullName });
    await sendEmailVerification(cred.user);
    return { verificationSent: true };
  };

  const completeOnboarding = async (data: {
    fullName: string;
    role: 'job_seeker' | 'employer';
    city: string;
    phone?: string;
  }) => {
    if (!auth.currentUser) throw new Error('Not signed in');
    await createUserProfile({
      uid: auth.currentUser.uid,
      email: auth.currentUser.email || '',
      fullName: data.fullName,
      phone: data.phone || '',
      role: data.role,
      city: data.city,
      headline: data.role === 'employer' ? 'Hiring Team' : 'Job Seeker',
      bio: '',
      skills: [],
      isPremium: false,
    });
    const fresh = await fetchUserProfile(auth.currentUser.uid);
    setProfile(fresh);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const resendVerification = async () => {
    if (!auth.currentUser) throw new Error('No signed-in user');
    await sendEmailVerification(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    setUser(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      await loadOrBootstrapProfile(auth.currentUser);
    }
  };

  const getIdToken = async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  const isAdmin = Boolean(
    user?.emailVerified &&
      (profile?.role === 'admin' ||
        user.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase()),
  );

  const needsOnboarding = Boolean(user && user.emailVerified && !profile && authReady);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        loading,
        isAdmin,
        needsOnboarding,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        completeOnboarding,
        resetPassword,
        resendVerification,
        logout,
        refreshProfile,
        getIdToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
