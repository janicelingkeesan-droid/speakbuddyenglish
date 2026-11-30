import React, { useState } from 'react';
import {
  ArrowRight,
  GraduationCap,
  Users,
  ShieldCheck,
  Mic,
  MessageCircle,
  BarChart3,
  Loader2,
} from 'lucide-react';
import { SpeakBuddyLogo } from '../components/SpeakBuddyLogo';
import { useAuth } from '../contexts/AuthContext';
import { UserRole } from '../types';

export const LoginView: React.FC = () => {
  const { signInWithEmail, signUpStudentWithEmail, startDemoSession } = useAuth();

  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [role, setRole] = useState<UserRole>('student');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (authMode === 'signup' && !fullName.trim()) {
      setError('Please enter your full name to create a student account.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      if (authMode === 'signup') {
        await signUpStudentWithEmail(fullName, trimmedEmail, password);
      } else {
        await signInWithEmail(trimmedEmail, password);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (demoRole: UserRole) => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await startDemoSession(demoRole);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F8FD] flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center px-4 py-10 sm:px-6 lg:px-8">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          {/* Left Brand Story Panel */}
          <div className="lg:col-span-5 bg-[#1E3A8A] text-white p-8 sm:p-10 flex flex-col justify-between">
            <div>
              <SpeakBuddyLogo darkSurface />
              <p className="mt-3 text-sm font-medium text-[#A7F3D0]">
                Never speak alone.
              </p>

              <h1 className="mt-8 text-2xl sm:text-3xl font-display font-bold leading-tight text-balance">
                Build speaking confidence one conversation at a time.
              </h1>
              <p className="mt-3 text-sm text-blue-100/90 leading-relaxed">
                Continuous English speaking practice with live AI scoring, an encouraging conversation partner, and real-time growth analytics—no attempt caps or rigid deadlines.
              </p>
            </div>

            <div className="mt-10 space-y-4 pt-6 border-t border-white/15">
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-white/10 text-[#A7F3D0] shrink-0">
                  <Mic className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Instant AI Speech Assessment</div>
                  <div className="text-xs text-blue-100/80">
                    Detailed scores across Fluency, Pronunciation, Grammar, and Vocabulary.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-white/10 text-[#A7F3D0] shrink-0">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">AI Speaking Buddy</div>
                  <div className="text-xs text-blue-100/80">
                    Real-time dialogue with gentle grammar nudges and vocabulary upgrades.
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="p-2 rounded-lg bg-white/10 text-[#A7F3D0] shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">Continuous Progress & Cohort Insights</div>
                  <div className="text-xs text-blue-100/80">
                    Track every completed attempt and export educator cohort reports.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Form & Instant Demo Panel */}
          <div className="lg:col-span-7 p-8 sm:p-10 flex flex-col justify-center">
            <div className="max-w-md w-full mx-auto">
              <h2 className="text-2xl font-display font-bold text-slate-900">
                {authMode === 'signin'
                  ? 'Sign in to your workspace'
                  : 'Create your student account'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {authMode === 'signin'
                  ? 'Sign in with Firebase Email & Password or try an instant demo session.'
                  : 'Register with Email & Password to start tracking your speaking progress.'}
              </p>

              {/* Auth Mode Toggle */}
              <div className="mt-5 flex items-center gap-4 border-b border-slate-200 text-sm">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setAuthMode('signin');
                    setError(null);
                  }}
                  className={`pb-2.5 font-semibold border-b-2 transition-colors ${
                    authMode === 'signin'
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setAuthMode('signup');
                    setRole('student');
                    setError(null);
                  }}
                  className={`pb-2.5 font-semibold border-b-2 transition-colors ${
                    authMode === 'signup'
                      ? 'border-[#1E3A8A] text-[#1E3A8A]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Create Student Account
                </button>
              </div>

              {/* Role Tabs (locked to student during self-registration) */}
              <div
                className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100"
                role="tablist"
                aria-label="Account role"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'student'}
                  onClick={() => {
                    setRole('student');
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                    role === 'student'
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  Student
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={role === 'teacher'}
                  disabled={authMode === 'signup'}
                  onClick={() => {
                    if (authMode === 'signup') return;
                    setRole('teacher');
                    setError(null);
                  }}
                  title={
                    authMode === 'signup'
                      ? 'Teacher accounts cannot be self-assigned during registration.'
                      : 'Teacher sign-in requires an authorized educator account'
                  }
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                    role === 'teacher'
                      ? 'bg-white text-[#1E3A8A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  Teacher
                </button>
              </div>

              {authMode === 'signup' && (
                <p className="mt-2 text-xs text-slate-500">
                  New registrations are created as Student accounts. Educator access is assigned by administrators.
                </p>
              )}

              {/* Standard Firebase Email/Password Form */}
              <form onSubmit={(e) => void handleFormSubmit(e)} className="mt-5 space-y-4">
                {authMode === 'signup' && (
                  <div>
                    <label
                      htmlFor="login-fullname"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="login-fullname"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-identifier"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      authMode === 'signup'
                        ? 'At least 6 characters'
                        : 'Enter your password'
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/20 focus:border-[#1E3A8A]"
                  />
                </div>

                {error && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#1E3A8A] hover:bg-[#172554] disabled:opacity-60 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>
                        {authMode === 'signup' ? 'Creating Account...' : 'Signing In...'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authMode === 'signup'
                          ? 'Create Student Account'
                          : 'Sign In with Email'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-slate-400">
                    Instant Demo Access (Separate from Firebase)
                  </span>
                </div>
              </div>

              {/* One-Click Demo Buttons */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('student')}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] disabled:opacity-60 border border-[#A7F3D0] text-emerald-950 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <GraduationCap className="w-4 h-4 text-[#10B981] shrink-0" />
                  <span>One-Click Demo Login (Student)</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDemoLogin('teacher')}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 disabled:opacity-60 border border-slate-200 text-slate-800 text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <Users className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  <span>One-Click Demo Login (Teacher)</span>
                </button>
              </div>

              <div className="mt-5 flex items-center gap-2 text-xs text-slate-400 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#10B981]" />
                <span>Firebase accounts stay strictly separated from local demo data.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
