import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Lock, RefreshCw } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute } from '../lib/permissions';
import {
  applyEmailVerificationCode,
  confirmResetPassword,
  logAuthDiagnostic,
  mapPasswordResetErrorMessage,
  mapVerificationErrorMessage,
  verifyResetCodeEmail,
} from '../services/authService';

type ActionStatus = 'loading' | 'verified' | 'reset-form' | 'reset-done' | 'error';

export function AuthActionPage() {
  const [searchParams] = useSearchParams();
  const { authReady, isAuthenticated, refreshVerificationStatus, role } = useAuth();

  const mode = searchParams.get('mode') ?? '';
  const oobCode = searchParams.get('oobCode') ?? '';

  const [status, setStatus] = useState<ActionStatus>('loading');
  const [message, setMessage] = useState<string>('');
  const [resetEmail, setResetEmail] = useState<string>('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const handledActionRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    const actionKey = `${mode}:${oobCode}`;
    if (handledActionRef.current === actionKey) return;
    handledActionRef.current = actionKey;

    async function handleAction() {
      if (!oobCode || (mode !== 'verifyEmail' && mode !== 'resetPassword')) {
        if (!isMountedRef.current) return;
        setStatus('error');
        setMessage('This authentication link is incomplete or unsupported. Request a new link from FirmOS.');
        return;
      }

      if (mode === 'verifyEmail') {
        try {
          await applyEmailVerificationCode(oobCode);
          if (isAuthenticated) {
            await refreshVerificationStatus();
          }
          if (!isMountedRef.current) return;
          setStatus('verified');
          setMessage('Your email address has been verified successfully.');
        } catch (err) {
          logAuthDiagnostic('action-verify-email', err);
          if (!isMountedRef.current) return;
          setStatus('error');
          setMessage(mapVerificationErrorMessage(err));
        }
        return;
      }

      try {
        const emailForReset = await verifyResetCodeEmail(oobCode);
        if (!isMountedRef.current) return;
        setResetEmail(emailForReset);
        setStatus('reset-form');
      } catch (err) {
        logAuthDiagnostic('action-verify-reset-code', err);
        if (!isMountedRef.current) return;
        setStatus('error');
        setMessage(mapPasswordResetErrorMessage(err));
      }
    }

    void handleAction();
  }, [authReady, mode, oobCode, isAuthenticated, refreshVerificationStatus]);

  const handlePasswordResetSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (newPassword.length < 6) {
      setFormError('Please enter a password with at least 6 characters.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await confirmResetPassword(oobCode, newPassword);
      setStatus('reset-done');
      setMessage('Your password has been updated. You can now sign in with your new password.');
    } catch (err) {
      logAuthDiagnostic('action-confirm-password-reset', err);
      setFormError(mapPasswordResetErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex justify-center">
          <FirmLogo variant="dark" />
        </div>

        <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
          {status === 'loading' && (
            <div className="py-4 text-center">
              <RefreshCw
                className="mx-auto h-7 w-7 animate-spin text-[#0B1F3A]"
                aria-hidden="true"
              />
              <h1 className="mt-4 text-[18px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Processing link…
              </h1>
              <p className="mt-1.5 text-[13px] text-[#64748B]">
                Please wait while we validate your request with Firebase Authentication.
              </p>
            </div>
          )}

          {status === 'verified' && (
            <div className="text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Email verified
              </h1>
              <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">{message}</p>
              <Link
                to={isAuthenticated && role ? getDefaultHomeRoute(role) : '/login'}
                className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
              >
                {isAuthenticated && role ? 'Continue to FirmOS' : 'Sign in to FirmOS'}
              </Link>
            </div>
          )}

          {status === 'reset-form' && (
            <>
              <div className="mb-6">
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                  Set a new password
                </h1>
                <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
                  Choose a new password for{' '}
                  <span className="font-medium text-[#0F172A]">{resetEmail}</span>.
                </p>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handlePasswordResetSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-[13px] font-medium text-[#334155]"
                  >
                    New password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="At least 6 characters"
                      className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-10 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B1F3A] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0B1F3A]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-[13px] font-medium text-[#334155]"
                  >
                    Confirm new password
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      id="confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Re-enter your new password"
                      className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B1F3A] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? 'Updating password…' : 'Update password'}
                </button>
              </form>
            </>
          )}

          {status === 'reset-done' && (
            <div className="text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Password updated
              </h1>
              <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">{message}</p>
              <Link
                to="/login"
                className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
              >
                Return to sign in
              </Link>
            </div>
          )}

          {status === 'error' && (
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Link could not be completed
              </h1>
              <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">{message}</p>
              <div className="mt-6 space-y-2.5">
                <Link
                  to={isAuthenticated ? '/unauthorized' : '/login'}
                  className="inline-flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
                >
                  {isAuthenticated ? 'Go to verification screen' : 'Return to sign in'}
                </Link>
                {mode === 'resetPassword' && (
                  <Link
                    to="/forgot-password"
                    className="inline-flex h-10 w-full items-center justify-center rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9]"
                  >
                    Request a new reset link
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
