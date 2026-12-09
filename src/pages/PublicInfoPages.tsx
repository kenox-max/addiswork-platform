import React, { useState } from 'react';
import { Check, ShieldCheck, Smartphone, Landmark } from 'lucide-react';
import type { PlatformSettings, SubscriptionPlan } from '../types/platform.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { useToast } from '../context/ToastContext.tsx';
import { formatEtb, generatePaymentReference } from '../lib/validation.ts';
import { makeId, submitContactMessage, submitPayment } from '../lib/firestore-service.ts';
import type { AppRoute } from '../components/Navbar.tsx';

interface PricingPageProps {
  plans: SubscriptionPlan[];
  settings: PlatformSettings;
  onNavigate: (route: AppRoute) => void;
}

export function PricingPage({ plans, settings, onNavigate }: PricingPageProps) {
  const { user, profile } = useAuth();
  const { showToast } = useToast();

  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlan | null>(null);
  const [provider, setProvider] = useState<'telebirr' | 'cbe_birr' | 'bank_transfer'>('telebirr');
  const [referenceCode, setReferenceCode] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const openCheckout = (plan: SubscriptionPlan) => {
    if (!user) {
      onNavigate('login');
      return;
    }
    if (plan.priceEtb === 0) {
      showToast('Free tier is included automatically with your account', 'info');
      return;
    }
    setReferenceCode(generatePaymentReference('AW'));
    setTransactionId('');
    setProofNote('');
    setSelectedPlan(plan);
  };

  const handleSubmitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile || !selectedPlan) return;
    if (!user.emailVerified) {
      showToast('Please verify your email address first', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await submitPayment({
        id: makeId('pay'),
        userId: user.uid,
        userEmail: profile.email,
        userName: profile.fullName,
        planId: selectedPlan.id,
        planName: selectedPlan.name,
        targetType: 'subscription',
        amountEtb: selectedPlan.priceEtb,
        provider,
        referenceCode,
        transactionId: transactionId.trim(),
        proofNote: proofNote.trim(),
        status: 'pending',
      });
      showToast(
        'Payment proof submitted for verification',
        'success',
        'Premium features activate automatically once an administrator approves your transaction.',
      );
      setSelectedPlan(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to submit payment proof', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const seekerPlans = plans.filter((p) => p.audience === 'job_seeker' && p.active);
  const employerPlans = plans.filter((p) => p.audience === 'employer' && p.active);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-12">
      <div className="max-w-2xl space-y-2">
        <h1 className="text-3xl font-bold text-slate-900">Transparent ETB Pricing</h1>
        <p className="text-base text-slate-600">
          Browsing and applying to jobs is always free. Upgrade only when you want AI CV tailoring, human CV review, or featured hiring placements.
        </p>
      </div>

      {/* Job Seeker Plans */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">For Job Seekers & Graduates</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {seekerPlans.map((plan) => (
            <div key={plan.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                  <p className="text-sm text-slate-600 mt-1">{plan.description}</p>
                </div>
                <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                  {plan.priceEtb === 0 ? '0 ETB' : formatEtb(plan.priceEtb)}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    {plan.priceEtb === 0 ? ' / forever' : ` / ${plan.durationDays} days`}
                  </span>
                </p>
                <ul className="space-y-2 text-sm text-slate-700">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openCheckout(plan)}
                className={`w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  plan.priceEtb > 0
                    ? 'bg-blue-800 text-white hover:bg-blue-900'
                    : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {plan.priceEtb === 0 ? 'Included Free' : 'Pay via Telebirr / CBE Birr'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Employer Plans */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">For Ethiopian Employers & NGOs</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {employerPlans.map((plan) => (
            <div key={plan.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                  <p className="text-sm text-slate-600 mt-1">{plan.description}</p>
                </div>
                <p className="text-3xl font-bold text-slate-900 font-mono tabular-nums">
                  {plan.priceEtb === 0 ? '0 ETB' : formatEtb(plan.priceEtb)}
                  <span className="text-xs font-sans font-normal text-slate-500">
                    {plan.priceEtb === 0 ? ' / starter' : ` / ${plan.durationDays} days`}
                  </span>
                </p>
                <ul className="space-y-2 text-sm text-slate-700">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => openCheckout(plan)}
                className={`w-full py-2.5 px-4 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                  plan.priceEtb > 0
                    ? 'bg-blue-800 text-white hover:bg-blue-900'
                    : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {plan.priceEtb === 0 ? 'Start Free Posting' : 'Subscribe via Telebirr / CBE'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Payment Reference & Proof Submission Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Complete Payment Verification</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedPlan.name} · {formatEtb(selectedPlan.priceEtb)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5 text-slate-700">
              <p className="font-semibold text-slate-900">
                Payment Reference: <span className="font-mono text-blue-800">{referenceCode}</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                <span>Telebirr: {settings.telebirrMerchant}</span>
              </p>
              <p className="flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-slate-500" />
                <span>CBE Birr / Bank: {settings.cbeAccount}</span>
              </p>
              <p className="text-slate-500 pt-1">
                Premium access is activated only after an administrator verifies your Transaction ID.
              </p>
            </div>

            <form onSubmit={handleSubmitPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Provider</label>
                <select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as typeof provider)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="telebirr">Telebirr</option>
                  <option value="cbe_birr">CBE Birr</option>
                  <option value="bank_transfer">Commercial Bank Transfer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Transaction / Receipt ID</label>
                <input
                  type="text"
                  required
                  value={transactionId}
                  onChange={(e) => setTransactionId(e.target.value)}
                  placeholder="e.g. TXN88294012ET"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Sender Phone / Note (optional)</label>
                <textarea
                  rows={2}
                  value={proofNote}
                  onChange={(e) => setProofNote(e.target.value)}
                  placeholder="Sender name or Telebirr phone number..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedPlan(null)}
                  className="px-4 py-2 text-sm border border-slate-300 rounded-lg text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AboutPage({ platformName }: { platformName: string }) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-blue-800">
          <ShieldCheck className="w-4 h-4" />
          <span>Built for Ethiopian Talent & Verified Employers</span>
        </div>
        <h1 className="text-3xl font-bold text-slate-900">About {platformName}</h1>
        <p className="text-base text-slate-600 leading-relaxed">
          {platformName} was engineered to replace fragmented social media job posts and unverified hiring links with a structured, trustworthy career platform tailored to Ethiopia.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <h2 className="text-base font-bold text-slate-900">Strict Verification Standards</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            No company receives a Verified Badge until our moderation team reviews their Ethiopian TIN and business registration reference. Every job listing passes automated anti-scam detection before publication.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
          <h2 className="text-base font-bold text-slate-900">Ethical Monetization</h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Job seekers never pay to register, search, build a basic A4 CV, or apply. Revenue comes transparently from optional recruiter subscriptions, featured job slots, and premium CV optimization.
          </p>
        </div>
      </div>
    </div>
  );
}

export function ContactPage({ settings }: { settings: PlatformSettings }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await submitContactMessage({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      showToast('Message received', 'success', 'Our Addis Ababa support team will reply by email.');
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Failed to send message', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
      <div className="md:col-span-5 space-y-4">
        <h1 className="text-3xl font-bold text-slate-900">Contact Support</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Reach our moderation, employer verification, or billing support teams in Addis Ababa.
        </p>
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2 text-sm">
          <p className="font-semibold text-slate-900">Direct Channels</p>
          <p className="text-slate-600">Email: {settings.contactEmail}</p>
          <p className="text-slate-600">Phone: {settings.contactPhone || '+251 11 555 0192'}</p>
          <p className="text-slate-600">Telegram: {settings.telegramBotUsername || '@AddisWorkAlertsBot'}</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="md:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Your Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Email Address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Message</label>
          <textarea
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <button
          type="submit"
          disabled={sending}
          className="px-5 py-2.5 text-sm font-medium bg-blue-800 text-white rounded-lg hover:bg-blue-900 cursor-pointer"
        >
          {sending ? 'Sending...' : 'Send Message'}
        </button>
      </form>
    </div>
  );
}

export function LegalPage({ type, platformName }: { type: 'privacy' | 'terms'; platformName: string }) {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-5">
      <h1 className="text-3xl font-bold text-slate-900">
        {type === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      </h1>
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
        {type === 'privacy' ? (
          <>
            <p>{platformName} isolates personal candidate information (email, Ethiopian phone number, CVs, and private applications) so only you and the employers you apply to can view your submitted materials.</p>
            <p>Company TIN numbers and business license references are isolated to authorized platform moderators for verification and never exposed publicly.</p>
            <p>AI CV optimization processes only the CV fields you explicitly submit and never fabricates qualifications or employment history.</p>
          </>
        ) : (
          <>
            <p>Employers must represent legitimate organizations operating in Ethiopia or offering legitimate remote contracts. Demanding registration, training, or processing fees from job applicants is strictly prohibited and leads to permanent suspension.</p>
            <p>All featured job placements and premium subscriptions in ETB require confirmed payment verification before activation.</p>
            <p>Users may withdraw pending applications or delete personal CV drafts at any time.</p>
          </>
        )}
      </div>
    </div>
  );
}
