import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { useAuth } from '../hooks/useAuth';

export function ForgotPasswordPage() {
  const { resetPassword, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!email.trim()) {
      setFormError('Please enter your registered email address.');
      return;
    }

    try {
      await resetPassword(email);
      setSubmitted(true);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to send password reset email.'
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F8FB] px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex justify-center">
          <FirmLogo variant="dark" />
        </div>

        <div className="rounded-lg border border-[#E4E9F0] bg-white p-7 sm:p-8">
          {submitted ? (
            <div className="text-center">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#DCFCE7] text-[#15803D]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                Check your email
              </h1>
              <p className="mt-2 text-[13px] leading-relaxed text-[#64748B]">
                If an authorized account exists for{' '}
                <span className="font-medium text-[#0F172A]">{email.trim()}</span>, a password
                reset link has been sent.
              </p>
              <Link
                to="/login"
                className="mt-6 inline-flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
              >
                Return to sign in
              </Link>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
                  Reset your password
                </h1>
                <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
                  Enter your account email and we&apos;ll send you a secure password reset link.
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
                  <label htmlFor="reset-email" className="block text-[13px] font-medium text-[#334155]">
                    Email address
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]"
                      aria-hidden="true"
                    />
                    <input
                      id="reset-email"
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

                <button
                  type="submit"
                  disabled={loading}
                  className="flex h-10 w-full items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? 'Sending link…' : 'Send reset link'}
                </button>
              </form>

              <Link
                to="/login"
                className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1C406D] hover:text-[#0B1F3A] hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to sign in</span>
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
