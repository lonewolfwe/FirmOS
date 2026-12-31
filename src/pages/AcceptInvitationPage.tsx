import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, MailCheck, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute } from '../lib/permissions';
import { isBasicValidEmail } from '../services/authService';
import { apiAcceptInvitation } from '../services/onboardingApi';

export function AcceptInvitationPage() {
  const { token = '' } = useParams<{ token: string }>();
  const {
    authReady,
    isAuthenticated,
    emailVerified,
    email: signedInEmail,
    login,
    registerAccount,
    sendVerificationEmail,
    refreshVerificationStatus,
    logout,
    loading,
  } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  const trimmedToken = token.trim();
  if (!trimmedToken || trimmedToken.length < 20) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
        <div className="w-full max-w-[440px]">
          <div className="mb-8 flex justify-center">
            <FirmLogo variant="dark" />
          </div>
          <div className="rounded-lg border border-[#E4E9F0] bg-white p-8 text-center">
            <AlertCircle className="mx-auto h-9 w-9 text-[#B91C1C]" aria-hidden="true" />
            <h1 className="mt-4 text-[20px] font-semibold text-[#0B1F3A]">Invalid invitation link</h1>
            <p className="mt-2 text-[13px] text-[#64748B]">
              This invitation link is incomplete or malformed. Request a fresh link from your firm administrator.
            </p>
            <Link
              to="/login"
              className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] text-[13px] font-medium text-white hover:bg-[#122E52]"
            >
              Go to Sign In
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!isBasicValidEmail(email)) {
      setError('Please enter the exact email address where you received the invitation.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (mode === 'signup' && password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await login(email.trim(), password);
      } else {
        await registerAccount(email.trim(), password, name.trim() || undefined);
        await sendVerificationEmail().catch(() => undefined);
        setStatusMessage(
          'Account created. Check your inbox (and spam/junk folder) to verify your email address, then click Refresh status below.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate right now.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      await sendVerificationEmail();
      setStatusMessage('Verification email sent. Check your inbox, spam, or junk folder.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const result = await refreshVerificationStatus();
      if (result.status === 'unverified') {
        setStatusMessage('Your email is still unverified. Click the link in your email and refresh again.');
      } else if (result.status === 'error') {
        setError(result.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAccept = async () => {
    setError(null);
    setStatusMessage(null);
    setBusy(true);
    try {
      const accepted = await apiAcceptInvitation(trimmedToken);
      await refreshVerificationStatus();
      navigate(getDefaultHomeRoute(accepted.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept this invitation.');
    } finally {
      setBusy(false);
    }
  };

  const isBusy = busy || loading;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex justify-center">
          <Link to="/" aria-label="FirmOS home">
            <FirmLogo variant="dark" />
          </Link>
        </div>

        <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
          <div className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1C406D]">
              {isAuthenticated && !emailVerified ? (
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              ) : (
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <h1 className="mt-4 text-[21px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
              Accept FirmOS Invitation
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#64748B]">
              Your role and firm access are securely assigned by the invitation link and cannot be
              modified during signup.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="mt-5 flex items-start gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-[13px] text-[#166534]"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusMessage}</span>
            </div>
          )}

          {!isAuthenticated ? (
            <div className="mt-6">
              <div className="mb-4 grid grid-cols-2 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] p-1 text-[12px] font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setError(null);
                  }}
                  className={`rounded py-1.5 transition-colors ${
                    mode === 'signup' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  New Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                  }}
                  className={`rounded py-1.5 transition-colors ${
                    mode === 'signin' ? 'bg-white text-[#0B1F3A] shadow-sm' : 'text-[#64748B]'
                  }`}
                >
                  Existing Account
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3.5" noValidate>
                {mode === 'signup' && (
                  <div>
                    <label htmlFor="inv-name" className="block text-[13px] font-medium text-[#334155]">
                      Full name
                    </label>
                    <input
                      id="inv-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Your full name"
                      className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="inv-email" className="block text-[13px] font-medium text-[#334155]">
                    Invited email address *
                  </label>
                  <input
                    id="inv-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="inv-password" className="block text-[13px] font-medium text-[#334155]">
                    Password *
                  </label>
                  <input
                    id="inv-password"
                    type="password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Min. 8 characters' : 'Enter your password'}
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isBusy}
                  className="flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                >
                  {isBusy
                    ? 'Please wait…'
                    : mode === 'signup'
                      ? 'Create Account & Continue'
                      : 'Sign In & Continue'}
                </button>
              </form>
            </div>
          ) : !emailVerified ? (
            <div className="mt-6 space-y-3">
              <p className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 text-center font-mono text-[12px] text-[#334155]">
                {signedInEmail}
              </p>
              <p className="text-center text-[12px] text-[#64748B]">
                Verify this email address before accepting the invitation.
              </p>
              <button
                type="button"
                onClick={handleResend}
                disabled={isBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0B1F3A] text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Resend verification email
              </button>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#0B1F3A] text-[13px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh verification status
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full text-center text-[12px] font-medium text-[#64748B] hover:text-[#0B1F3A]"
              >
                Use a different email account
              </button>
            </div>
          ) : (
            <div className="mt-6 space-y-3">
              <p className="rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 text-center font-mono text-[12px] text-[#334155]">
                Verified: {signedInEmail}
              </p>
              <button
                type="button"
                onClick={handleAccept}
                disabled={isBusy}
                className="flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
              >
                {isBusy ? 'Activating membership…' : 'Accept Invitation & Join Firm'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full text-center text-[12px] font-medium text-[#64748B] hover:text-[#0B1F3A]"
              >
                Sign out and switch email
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
