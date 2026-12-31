import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Link2,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute, ROLE_LABELS } from '../lib/permissions';
import {
  loadPendingFirmDraft,
  VERIFICATION_RESEND_COOLDOWN_MS,
} from '../services/authService';

export type UnauthorizedReason =
  | 'email-unverified'
  | 'membership-inactive'
  | 'forbidden-role';

interface UnauthorizedPageProps {
  reason?: UnauthorizedReason;
}

type FeedbackState =
  | { tone: 'success' | 'info' | 'error'; message: string }
  | null;

function getCooldownStorageKey(uid: string): string {
  return `firmos:verify-resend-until:${uid}`;
}

function readCooldownRemainingSeconds(uid: string | null): number {
  if (!uid) return 0;
  try {
    const raw = window.sessionStorage.getItem(getCooldownStorageKey(uid));
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    const remaining = Math.ceil((until - Date.now()) / 1000);
    return remaining > 0 ? remaining : 0;
  } catch {
    return 0;
  }
}

function writeCooldownUntil(uid: string | null, durationMs: number): void {
  if (!uid) return;
  try {
    window.sessionStorage.setItem(
      getCooldownStorageKey(uid),
      String(Date.now() + durationMs)
    );
  } catch {
    // Ignore storage access errors in restricted iframe contexts.
  }
}

function extractInviteToken(raw: string): string {
  const trimmed = raw.trim();
  const match = /\/invite\/([^/?#]+)/i.exec(trimmed);
  if (match?.[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return trimmed;
}

export function UnauthorizedPage({ reason }: UnauthorizedPageProps) {
  const {
    authReady,
    isAuthenticated,
    uid,
    email,
    emailVerified,
    firmId,
    active,
    role,
    logout,
    sendVerificationEmail,
    refreshVerificationStatus,
    loading,
  } = useAuth();
  const navigate = useNavigate();

  const [actionBusy, setActionBusy] = useState<'resend' | 'refresh' | 'logout' | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const [inviteInput, setInviteInput] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState<number>(() =>
    readCooldownRemainingSeconds(uid)
  );

  useEffect(() => {
    setCooldownSeconds(readCooldownRemainingSeconds(uid));
  }, [uid]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!reason && emailVerified && active && role) {
    return <Navigate to={getDefaultHomeRoute(role)} replace />;
  }

  const pendingDraft = loadPendingFirmDraft(uid);
  const resolvedReason: UnauthorizedReason =
    reason ??
    (!emailVerified
      ? 'email-unverified'
      : !active || !role
        ? 'membership-inactive'
        : 'forbidden-role');

  const isBusy = loading || actionBusy !== null;

  const handleResend = async () => {
    if (cooldownSeconds > 0 || isBusy) return;
    setFeedback(null);
    setActionBusy('resend');
    try {
      await sendVerificationEmail();
      writeCooldownUntil(uid, VERIFICATION_RESEND_COOLDOWN_MS);
      setCooldownSeconds(Math.ceil(VERIFICATION_RESEND_COOLDOWN_MS / 1000));
      setFeedback({
        tone: 'success',
        message: `Verification email sent to ${email ?? 'your email address'}. Check your inbox, spam, or junk folder, click the link, and then refresh your verification status.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Unable to send the verification email right now. Please try again.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefresh = async () => {
    if (isBusy) return;
    setFeedback(null);
    setActionBusy('refresh');
    try {
      const result = await refreshVerificationStatus();

      if (result.status === 'signed-out') {
        navigate('/login', { replace: true });
        return;
      }

      if (result.status === 'verified-active') {
        if (result.profile.role) {
          navigate(getDefaultHomeRoute(result.profile.role), { replace: true });
          return;
        }
        setFeedback({
          tone: 'info',
          message:
            'Your email is verified, but no active firm role is assigned to your account yet.',
        });
        return;
      }

      if (result.status === 'unverified') {
        setFeedback({
          tone: 'info',
          message:
            'Your email address is still unverified. Open the verification link sent to your email, then click Refresh verification status again.',
        });
        return;
      }

      if (result.status === 'verified-inactive') {
        setFeedback({
          tone: 'info',
          message: !result.profile.firmId
            ? 'Your email is verified. Register your CA firm below or open an invitation link from your firm administrator.'
            : 'Your email is verified, but your firm membership is currently inactive. Contact your firm administrator.',
        });
        return;
      }

      if (result.status === 'error') {
        setFeedback({
          tone: 'error',
          message: result.message,
        });
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleInviteNavigate = (event: FormEvent) => {
    event.preventDefault();
    const extracted = extractInviteToken(inviteInput);
    if (extracted.length < 20) {
      setFeedback({
        tone: 'error',
        message: 'Paste the full invitation link or token provided by your firm administrator.',
      });
      return;
    }
    navigate(`/invite/${encodeURIComponent(extracted)}`);
  };

  const handleLogout = async () => {
    setFeedback(null);
    setActionBusy('logout');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (err) {
      setFeedback({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to sign out. Please try again.',
      });
    } finally {
      setActionBusy(null);
    }
  };

  const renderFeedback = () => {
    if (!feedback) return null;

    if (feedback.tone === 'success') {
      return (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3.5 py-2.5 text-left text-[13px] text-[#166534]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      );
    }

    if (feedback.tone === 'info') {
      return (
        <div
          role="status"
          className="mt-5 flex items-start gap-2.5 rounded-md border border-[#FDE68A] bg-[#FFFBEB] px-3.5 py-2.5 text-left text-[13px] text-[#92400E]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      );
    }

    return (
      <div
        role="alert"
        className="mt-5 flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-left text-[13px] text-[#991B1B]"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{feedback.message}</span>
      </div>
    );
  };

  if (resolvedReason === 'email-unverified') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
        <div className="w-full max-w-[480px]">
          <div className="mb-8 flex justify-center">
            <FirmLogo variant="dark" />
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]">
              <MailCheck className="h-6 w-6" aria-hidden="true" />
            </div>

            <h1 className="mt-5 text-center text-[22px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
              Verify your email address
            </h1>
            <p className="mt-2 text-center text-[13px] leading-relaxed text-[#64748B]">
              {pendingDraft
                ? `Your firm registration for "${pendingDraft.firmName}" is saved. Verify your email below to automatically provision your firm workspace and Partner access.`
                : 'Email verification is required before you can access the FirmOS workspace. Verify the account below, then refresh your status to continue.'}
            </p>

            {email && (
              <p className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 text-center font-mono text-[12px] text-[#334155]">
                {email}
              </p>
            )}

            <div className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3.5 py-3 text-[12px] leading-relaxed text-[#475569]">
              <p className="font-medium text-[#0B1F3A]">Didn&apos;t see the email?</p>
              <p className="mt-1">
                Check your inbox, <span className="font-medium">spam</span>, and{' '}
                <span className="font-medium">junk</span> folders for a verification message from
                Firebase Authentication. If it still hasn&apos;t arrived, resend it below.
              </p>
            </div>

            {renderFeedback()}

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handleResend}
                disabled={isBusy || cooldownSeconds > 0}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {actionBusy === 'resend'
                    ? 'Sending verification email…'
                    : cooldownSeconds > 0
                      ? `Resend available in ${cooldownSeconds}s`
                      : 'Resend verification email'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleRefresh}
                disabled={isBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#0B1F3A] bg-white px-4 text-[13px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${actionBusy === 'refresh' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>
                  {actionBusy === 'refresh'
                    ? 'Checking verification status…'
                    : pendingDraft
                      ? 'I verified my email — Provision firm'
                      : 'Refresh verification status'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                disabled={isBusy}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{actionBusy === 'logout' ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Verified user without active firm membership -> clear onboarding options
  if (resolvedReason === 'membership-inactive') {
    const isDeactivated = Boolean(firmId && role && !active);
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
        <div className="w-full max-w-[500px]">
          <div className="mb-8 flex justify-center">
            <FirmLogo variant="dark" />
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1C406D]">
              <Building2 className="h-6 w-6" aria-hidden="true" />
            </div>

            <h1 className="mt-5 text-center text-[21px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
              {isDeactivated
                ? 'Your firm membership is inactive'
                : 'Welcome to FirmOS — set up your access'}
            </h1>
            <p className="mt-2 text-center text-[13px] leading-relaxed text-[#64748B]">
              {isDeactivated
                ? 'Your email is verified, but your firm membership has been deactivated. Contact your firm Partner to reactivate your account.'
                : 'Your email is verified, and you are not yet a member of a CA firm workspace. Register your CA firm as the founding Partner or accept an invitation from an existing firm.'}
            </p>

            {email && (
              <p className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 text-center font-mono text-[12px] text-[#334155]">
                Verified: {email}
              </p>
            )}

            {renderFeedback()}

            {!isDeactivated && (
              <div className="mt-6 space-y-4">
                <Link
                  to="/register"
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52]"
                >
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                  {pendingDraft ? `Complete registration: ${pendingDraft.firmName}` : 'Register Your CA Firm'}
                </Link>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[#E4E9F0]" />
                  <span className="shrink-0 px-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[#94A3B8]">
                    or accept an invitation
                  </span>
                  <div className="flex-grow border-t border-[#E4E9F0]" />
                </div>

                <form onSubmit={handleInviteNavigate} className="flex gap-2">
                  <input
                    type="text"
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value)}
                    placeholder="Paste invitation link or token"
                    className="h-10 min-w-0 flex-1 rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md border border-[#0B1F3A] bg-white px-3.5 text-[13px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Open
                  </button>
                </form>
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 border-t border-[#E4E9F0] pt-5">
              <button
                type="button"
                onClick={handleRefresh}
                disabled={isBusy}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${actionBusy === 'refresh' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{actionBusy === 'refresh' ? 'Checking…' : 'Refresh status'}</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isBusy}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{actionBusy === 'logout' ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex justify-center">
          <FirmLogo variant="dark" />
        </div>

        <div className="rounded-lg border border-[#E4E9F0] bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>

          <h1 className="mt-5 text-[20px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
            Access restricted
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
            Your current role ({role ? ROLE_LABELS[role] : 'Unassigned'}) does not have permission to
            view this page.
          </p>

          {email && (
            <p className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 font-mono text-[12px] text-[#334155]">
              {email}
            </p>
          )}

          {renderFeedback()}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {role && active && emailVerified && (
              <Link
                to={getDefaultHomeRoute(role)}
                className="inline-flex h-10 items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
              >
                Go to my workspace
              </Link>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={isBusy}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
