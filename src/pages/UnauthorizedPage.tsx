import { Link, useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute, ROLE_LABELS } from '../lib/permissions';

export type UnauthorizedReason =
  | 'email-unverified'
  | 'membership-inactive'
  | 'forbidden-role';

interface UnauthorizedPageProps {
  reason?: UnauthorizedReason;
}

export function UnauthorizedPage({ reason }: UnauthorizedPageProps) {
  const { email, emailVerified, active, role, logout, refreshProfile, loading } = useAuth();
  const navigate = useNavigate();

  const resolvedReason: UnauthorizedReason =
    reason ??
    (!emailVerified
      ? 'email-unverified'
      : !active || !role
        ? 'membership-inactive'
        : 'forbidden-role');

  const content: Record<UnauthorizedReason, { title: string; message: string }> = {
    'email-unverified': {
      title: 'Email verification required',
      message:
        'Your email address has not been verified yet. Please verify your email and click refresh to continue.',
    },
    'membership-inactive': {
      title: 'Account awaiting firm authorization',
      message:
        'Your sign-in succeeded, but no active firm membership or role is currently assigned to your account. Contact your firm administrator.',
    },
    'forbidden-role': {
      title: 'Access restricted',
      message: `Your current role (${role ? ROLE_LABELS[role] : 'Unassigned'}) does not have permission to view this page.`,
    },
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const handleRefresh = async () => {
    const refreshed = await refreshProfile();
    if (refreshed?.emailVerified && refreshed.active && refreshed.role) {
      navigate(getDefaultHomeRoute(refreshed.role), { replace: true });
    }
  };

  const { title, message } = content[resolvedReason];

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
            {title}
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">{message}</p>

          {email && (
            <p className="mt-4 rounded-md border border-[#E4E9F0] bg-[#F8FAFC] px-3 py-2 font-mono text-[12px] text-[#334155]">
              {email}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
            {resolvedReason === 'forbidden-role' && role && active && emailVerified ? (
              <Link
                to={getDefaultHomeRoute(role)}
                className="inline-flex h-10 items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
              >
                Go to my workspace
              </Link>
            ) : (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={loading}
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] disabled:opacity-60"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refresh status</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              disabled={loading}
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
