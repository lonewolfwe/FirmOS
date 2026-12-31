import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute } from '../lib/permissions';

interface LocationState {
  from?: {
    pathname?: string;
  };
}

export function LoginPage() {
  const { authReady, isAuthenticated, active, role, emailVerified, login, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LocationState | null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated && emailVerified && active && role) {
    return <Navigate to={getDefaultHomeRoute(role)} replace />;
  }

  if (isAuthenticated && (!emailVerified || !active || !role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError('Please enter both your email address and password.');
      return;
    }

    try {
      const profile = await login(email, password);
      if (!profile.emailVerified || !profile.active || !profile.role) {
        navigate('/unauthorized', { replace: true });
        return;
      }

      const defaultTarget = getDefaultHomeRoute(profile.role);
      const requestedPath = state?.from?.pathname;
      const isClient = profile.role === 'client';

      if (
        requestedPath &&
        requestedPath !== '/login' &&
        requestedPath !== '/forgot-password' &&
        requestedPath !== '/auth/action' &&
        requestedPath !== '/unauthorized' &&
        (!isClient || requestedPath.startsWith('/workspace'))
      ) {
        navigate(requestedPath, { replace: true });
      } else {
        navigate(defaultTarget, { replace: true });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
    }
  };

  return (
    <div className="flex min-h-screen bg-[#F6F8FB]">
      {/* Left institutional panel (desktop) */}
      <div className="hidden w-[44%] flex-col justify-between bg-[#0B1F3A] p-12 text-white lg:flex">
        <FirmLogo variant="light" />

        <div className="max-w-md space-y-5">
          <p className="font-mono text-[12px] tracking-[0.06em] text-[#94ADC9]">
            PRACTICE OPERATIONS &amp; COMPLIANCE
          </p>
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] text-white">
            Centralized document control for Chartered Accountants.
          </h1>
          <p className="text-[14px] leading-relaxed text-[#C2D1E3]">
            Manage client engagements, compliance document requests, verification queues, and statutory deadlines inside one role-isolated workspace.
          </p>
        </div>

        <div className="border-t border-white/10 pt-5 text-[12px] text-[#94ADC9]">
          <p>Access is restricted to authorized firm members and invited clients.</p>
        </div>
      </div>

      {/* Right login form */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 flex justify-center lg:hidden">
            <FirmLogo variant="dark" />
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
            <div className="mb-6">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Sign in to FirmOS
              </h2>
              <p className="mt-1 text-[13px] text-[#64748B]">
                Enter your firm or client portal credentials to continue.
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

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-[13px] font-medium text-[#334155]">
                  Email address
                </label>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@firm.in"
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="block text-[13px] font-medium text-[#334155]">
                    Password
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-[12px] font-medium text-[#1C406D] hover:text-[#0B1F3A] hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
                <div className="relative mt-1.5">
                  <Lock
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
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

              <button
                type="submit"
                disabled={loading}
                className="flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <div className="mt-6 space-y-2 border-t border-[#E4E9F0] pt-4 text-center text-[12px] leading-relaxed text-[#64748B]">
              <p>
                Setting up a new practice?{' '}
                <Link
                  to="/register"
                  className="font-medium text-[#1C406D] hover:text-[#0B1F3A] hover:underline"
                >
                  Register Your CA Firm
                </Link>
              </p>
              <p>Managers, Staff, and Clients join exclusively by firm invitation.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
