import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  UserCheck,
} from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute } from '../lib/permissions';
import {
  isBasicValidEmail,
  savePendingFirmDraft,
} from '../services/authService';
import { apiRegisterFirm } from '../services/onboardingApi';

interface FormValues {
  firmName: string;
  registrationNo: string;
  firmEmail: string;
  contactPhone: string;
  officeAddress: string;
  partnerName: string;
  partnerEmail: string;
  password: string;
  confirmPassword: string;
  partnerPhone: string;
  termsAccepted: boolean;
}

const INITIAL_VALUES: FormValues = {
  firmName: '',
  registrationNo: '',
  firmEmail: '',
  contactPhone: '',
  officeAddress: '',
  partnerName: '',
  partnerEmail: '',
  password: '',
  confirmPassword: '',
  partnerPhone: '',
  termsAccepted: false,
};

export function FirmRegistrationPage() {
  const {
    authReady,
    isAuthenticated,
    emailVerified,
    email: currentUserEmail,
    displayName: currentUserDisplayName,
    active,
    role,
    uid,
    registerAccount,
    sendVerificationEmail,
    refreshVerificationStatus,
    loading,
  } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [values, setValues] = useState<FormValues>(() => ({
    ...INITIAL_VALUES,
    partnerEmail: currentUserEmail ?? '',
    partnerName: currentUserDisplayName && currentUserDisplayName !== 'FirmOS User' ? currentUserDisplayName : '',
  }));
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  // Already active firm members go straight to their dashboard.
  if (isAuthenticated && emailVerified && active && role) {
    return <Navigate to={getDefaultHomeRoute(role)} replace />;
  }

  const updateField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const validateStep1 = (): string | null => {
    if (!values.firmName.trim()) return 'CA firm name is required.';
    if (values.registrationNo.trim().length > 64) {
      return 'Firm registration number must be 64 characters or fewer.';
    }
    if (!isBasicValidEmail(values.firmEmail)) return 'Please enter a valid firm email address.';
    if (values.contactPhone.trim().length < 7) {
      return 'Please enter a valid firm contact number.';
    }
    if (values.officeAddress.trim().length < 5) {
      return 'Please enter the firm office address.';
    }
    return null;
  };

  const validateStep2 = (): string | null => {
    if (!values.partnerName.trim()) return 'First Partner full name is required.';
    if (!isAuthenticated) {
      if (!isBasicValidEmail(values.partnerEmail)) {
        return 'Please enter a valid Partner email address.';
      }
      if (values.password.length < 8) {
        return 'Password must be at least 8 characters long.';
      }
      if (values.password !== values.confirmPassword) {
        return 'Passwords do not match.';
      }
    }
    if (values.partnerPhone.trim() && values.partnerPhone.trim().length < 7) {
      return 'Please enter a valid Partner contact number or leave it blank.';
    }
    return null;
  };

  const handleNext = () => {
    setError(null);
    if (step === 1) {
      const msg = validateStep1();
      if (msg) {
        setError(msg);
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const msg = validateStep2();
      if (msg) {
        setError(msg);
        return;
      }
      setStep(3);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const err1 = validateStep1();
    if (err1) {
      setStep(1);
      setError(err1);
      return;
    }
    const err2 = validateStep2();
    if (err2) {
      setStep(2);
      setError(err2);
      return;
    }
    if (!values.termsAccepted) {
      setError('You must accept the FirmOS Terms of Service and Privacy Policy to continue.');
      return;
    }

    setSubmitting(true);
    try {
      const draft = {
        firmName: values.firmName.trim(),
        registrationNo: values.registrationNo.trim() || undefined,
        firmEmail: values.firmEmail.trim().toLowerCase(),
        contactPhone: values.contactPhone.trim(),
        officeAddress: values.officeAddress.trim(),
        partnerName: values.partnerName.trim(),
        partnerPhone: values.partnerPhone.trim() || undefined,
        termsAccepted: true,
        savedAt: new Date().toISOString(),
      };

      // Case 1: Already signed in and email already verified -> provision firm workspace immediately.
      if (isAuthenticated && emailVerified && uid) {
        savePendingFirmDraft(uid, draft);
        await apiRegisterFirm({
          firmName: draft.firmName,
          registrationNo: draft.registrationNo,
          firmEmail: draft.firmEmail,
          contactPhone: draft.contactPhone,
          officeAddress: draft.officeAddress,
          partnerName: draft.partnerName,
          partnerPhone: draft.partnerPhone,
        });
        const refreshed = await refreshVerificationStatus();
        if (refreshed.status === 'verified-active' && refreshed.profile.role) {
          navigate(getDefaultHomeRoute(refreshed.profile.role), { replace: true });
          return;
        }
        navigate('/unauthorized', { replace: true });
        return;
      }

      // Case 2: Already signed in but unverified -> save draft and resend verification.
      if (isAuthenticated && !emailVerified && uid) {
        savePendingFirmDraft(uid, draft);
        await sendVerificationEmail();
        navigate('/unauthorized', { replace: true });
        return;
      }

      // Case 3: New founding Partner -> create Firebase Auth account, save password-free draft,
      // send verification email, and direct to verification-pending screen.
      const user = await registerAccount(
        values.partnerEmail.trim(),
        values.password,
        values.partnerName.trim()
      );
      savePendingFirmDraft(user.uid, draft);

      try {
        await sendVerificationEmail();
      } catch {
        // User can resend immediately on the verification screen if rate-limited or transient failure.
      }

      navigate('/unauthorized', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete registration right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const busy = loading || submitting;

  const steps = [
    { num: 1 as const, label: 'Firm Details', icon: Building2 },
    { num: 2 as const, label: 'First Partner', icon: UserCheck },
    { num: 3 as const, label: 'Confirmation', icon: FileCheck2 },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
      <header className="border-b border-[#E4E9F0] bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label="FirmOS home">
            <FirmLogo variant="dark" />
          </Link>
          <Link
            to="/login"
            className="text-[13px] font-medium text-[#1C406D] hover:text-[#0B1F3A] hover:underline"
          >
            Already registered? Sign in
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6">
        <div className="mb-8">
          <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
            Register your CA firm
          </h1>
          <p className="mt-1.5 text-[14px] text-[#64748B]">
            Create your firm workspace and founding Partner account. Managers, Staff, and Clients
            are added by invitation after verification.
          </p>
        </div>

        {/* Step progress indicator */}
        <ol className="mb-6 grid grid-cols-3 gap-2" aria-label="Registration steps">
          {steps.map(({ num, label, icon: Icon }) => {
            const isCurrent = step === num;
            const isDone = step > num;
            return (
              <li
                key={num}
                className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-[12px] font-medium ${
                  isCurrent
                    ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                    : isDone
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#166534]'
                      : 'border-[#E4E9F0] bg-white text-[#64748B]'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{num}. {label}</span>
              </li>
            );
          })}
        </ol>

        <form onSubmit={handleSubmit} className="rounded-lg border border-[#E4E9F0] bg-white p-6 sm:p-8" noValidate>
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-[13px] text-[#991B1B]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[#0B1F3A]">Step 1 — Firm Details</h2>
              <div>
                <label htmlFor="firm-name" className="block text-[13px] font-medium text-[#334155]">
                  CA firm name *
                </label>
                <input
                  id="firm-name"
                  type="text"
                  required
                  value={values.firmName}
                  onChange={(e) => updateField('firmName', e.target.value)}
                  placeholder="e.g. Sharma & Kulkarni Associates"
                  className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="firm-reg-no" className="block text-[13px] font-medium text-[#334155]">
                    Firm registration number (FRN)
                  </label>
                  <input
                    id="firm-reg-no"
                    type="text"
                    value={values.registrationNo}
                    onChange={(e) => updateField('registrationNo', e.target.value)}
                    placeholder="Optional (e.g. 123456W)"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="firm-phone" className="block text-[13px] font-medium text-[#334155]">
                    Firm contact number *
                  </label>
                  <input
                    id="firm-phone"
                    type="tel"
                    required
                    value={values.contactPhone}
                    onChange={(e) => updateField('contactPhone', e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="firm-email" className="block text-[13px] font-medium text-[#334155]">
                  Firm email address *
                </label>
                <input
                  id="firm-email"
                  type="email"
                  required
                  value={values.firmEmail}
                  onChange={(e) => updateField('firmEmail', e.target.value)}
                  placeholder="office@yourfirm.in"
                  className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="firm-address" className="block text-[13px] font-medium text-[#334155]">
                  Office address *
                </label>
                <textarea
                  id="firm-address"
                  rows={3}
                  required
                  value={values.officeAddress}
                  onChange={(e) => updateField('officeAddress', e.target.value)}
                  placeholder="Street, Suite, City, State, PIN"
                  className="mt-1.5 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-[16px] font-semibold text-[#0B1F3A]">
                Step 2 — First Partner Details
              </h2>
              {isAuthenticated && (
                <div className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-[12px] text-[#1E3A8A]">
                  You are signed in as <span className="font-mono font-medium">{currentUserEmail}</span>.
                  Your existing account will be linked as the founding Partner once verified.
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="partner-name" className="block text-[13px] font-medium text-[#334155]">
                    Full name *
                  </label>
                  <input
                    id="partner-name"
                    type="text"
                    required
                    value={values.partnerName}
                    onChange={(e) => updateField('partnerName', e.target.value)}
                    placeholder="CA Full Name"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="partner-phone" className="block text-[13px] font-medium text-[#334155]">
                    Contact number
                  </label>
                  <input
                    id="partner-phone"
                    type="tel"
                    value={values.partnerPhone}
                    onChange={(e) => updateField('partnerPhone', e.target.value)}
                    placeholder="Optional"
                    className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>
              </div>

              {!isAuthenticated && (
                <>
                  <div>
                    <label htmlFor="partner-email" className="block text-[13px] font-medium text-[#334155]">
                      Partner email address *
                    </label>
                    <input
                      id="partner-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={values.partnerEmail}
                      onChange={(e) => updateField('partnerEmail', e.target.value)}
                      placeholder="partner@yourfirm.in"
                      className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="partner-password" className="block text-[13px] font-medium text-[#334155]">
                        Password *
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="partner-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={values.password}
                          onChange={(e) => updateField('password', e.target.value)}
                          placeholder="Min. 8 characters"
                          className="h-10 w-full rounded-md border border-[#CBD5E1] pl-3 pr-10 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0B1F3A]"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="partner-confirm-password" className="block text-[13px] font-medium text-[#334155]">
                        Confirm password *
                      </label>
                      <input
                        id="partner-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        value={values.confirmPassword}
                        onChange={(e) => updateField('confirmPassword', e.target.value)}
                        placeholder="Re-enter password"
                        className="mt-1.5 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <h2 className="text-[16px] font-semibold text-[#0B1F3A]">
                Step 3 — Review &amp; Confirm
              </h2>

              <div className="divide-y divide-[#E4E9F0] rounded-md border border-[#E4E9F0] bg-[#F8FAFC] text-[13px]">
                <div className="p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                    Firm Details
                  </p>
                  <p className="mt-1.5 font-semibold text-[#0B1F3A]">{values.firmName}</p>
                  {values.registrationNo && (
                    <p className="mt-0.5 font-mono text-[12px] text-[#475569]">
                      FRN: {values.registrationNo}
                    </p>
                  )}
                  <p className="mt-1 text-[#475569]">{values.firmEmail} · {values.contactPhone}</p>
                  <p className="mt-1 whitespace-pre-line text-[#475569]">{values.officeAddress}</p>
                </div>
                <div className="p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#64748B]">
                    Founding Partner
                  </p>
                  <p className="mt-1.5 font-semibold text-[#0B1F3A]">{values.partnerName}</p>
                  <p className="mt-0.5 font-mono text-[12px] text-[#475569]">
                    {isAuthenticated ? currentUserEmail : values.partnerEmail}
                  </p>
                  {values.partnerPhone && (
                    <p className="mt-0.5 text-[#475569]">{values.partnerPhone}</p>
                  )}
                  <p className="mt-1.5 text-[12px] text-[#1C406D]">
                    Role granted after email verification: <span className="font-semibold">Partner (Owner)</span>
                  </p>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[#334155]">
                <input
                  type="checkbox"
                  checked={values.termsAccepted}
                  onChange={(e) => updateField('termsAccepted', e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1F3A]"
                />
                <span>
                  I confirm I am authorized to register this CA firm and I accept the FirmOS Terms of
                  Service and Privacy Policy.
                </span>
              </label>

              <p className="text-[12px] text-[#64748B]">
                No active firm access is provisioned until your email address is verified.
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="mt-7 flex items-center justify-between gap-3 border-t border-[#E4E9F0] pt-5">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep((prev) => (prev === 3 ? 2 : 1));
                }}
                disabled={busy}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
            ) : (
              <Link
                to="/"
                className="inline-flex h-10 items-center gap-1.5 text-[13px] font-medium text-[#64748B] hover:text-[#0B1F3A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Cancel
              </Link>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-5 text-[13px] font-medium text-white hover:bg-[#122E52]"
              >
                Continue
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center justify-center rounded-md bg-[#0B1F3A] px-5 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
              >
                {busy
                  ? 'Submitting registration…'
                  : isAuthenticated && emailVerified
                    ? 'Create Firm Workspace'
                    : 'Register Firm & Verify Email'}
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
