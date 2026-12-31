import { Link, Navigate } from 'react-router-dom';
import { Building2, CheckCircle2, FileCheck2, ShieldCheck, Users } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { AuthLoadingScreen } from '../components/auth/AuthLoadingScreen';
import { useAuth } from '../hooks/useAuth';
import { getDefaultHomeRoute } from '../lib/permissions';

export function LandingPage() {
  const { authReady, isAuthenticated, emailVerified, active, role } = useAuth();

  if (!authReady) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated && emailVerified && active && role) {
    return <Navigate to={getDefaultHomeRoute(role)} replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8FB] text-[#0F172A]">
      {/* Header */}
      <header className="border-b border-[#E4E9F0] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <FirmLogo variant="dark" />
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="inline-flex h-9 items-center justify-center rounded-md px-3.5 text-[13px] font-medium text-[#334155] transition-colors hover:bg-[#F1F5F9] hover:text-[#0B1F3A]"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="inline-flex h-9 items-center justify-center rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#122E52]"
            >
              Register Your CA Firm
            </Link>
          </div>
        </div>
      </header>

      {/* Main hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="font-mono text-[12px] font-medium tracking-[0.06em] text-[#1C406D]">
                MULTI-TENANT PRACTICE MANAGEMENT FOR CHARTERED ACCOUNTANTS
              </p>
              <h1 className="mt-4 text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] text-[#0B1F3A] sm:text-[42px]">
                One secure workspace for your CA firm, team, and client engagements.
              </h1>
              <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-[#475569]">
                Register your firm workspace, verify your founding Partner account, invite Managers
                and Staff by single-use invitation, and onboard clients into isolated portals with
                role-based access control enforced end to end.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to="/register"
                  className="inline-flex h-11 items-center justify-center rounded-md bg-[#0B1F3A] px-6 text-[14px] font-medium text-white transition-colors hover:bg-[#122E52]"
                >
                  Register Your CA Firm
                </Link>
                <Link
                  to="/login"
                  className="inline-flex h-11 items-center justify-center rounded-md border border-[#CBD5E1] bg-white px-6 text-[14px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F1F5F9]"
                >
                  Sign In
                </Link>
              </div>

              <p className="mt-4 text-[12px] text-[#64748B]">
                Only CA firms register publicly. Managers, Staff, and Clients join exclusively via
                verified firm invitations.
              </p>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-lg border border-[#E4E9F0] bg-white p-6 sm:p-7">
                <h2 className="text-[15px] font-semibold text-[#0B1F3A]">
                  How FirmOS onboarding works
                </h2>
                <ol className="mt-5 space-y-4">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#0B1F3A] font-mono text-[11px] font-semibold text-white">
                      1
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#0F172A]">
                        Register your CA firm
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-[#64748B]">
                        Submit firm details and create the founding Partner account.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#0B1F3A] font-mono text-[11px] font-semibold text-white">
                      2
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#0F172A]">
                        Verify Partner email
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-[#64748B]">
                        FirmOS provisions your isolated firm workspace only after email verification.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#0B1F3A] font-mono text-[11px] font-semibold text-white">
                      3
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#0F172A]">
                        Invite team &amp; clients
                      </p>
                      <p className="mt-0.5 text-[12px] leading-relaxed text-[#64748B]">
                        Issue single-use, expiring invitations for Managers, Staff, and Client portals.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities strip */}
        <section className="border-t border-[#E4E9F0] bg-white">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
            <div className="rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-5">
              <Building2 className="h-5 w-5 text-[#1C406D]" aria-hidden="true" />
              <h3 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Tenant Isolation</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#64748B]">
                Every firm workspace, member record, and client file is strictly isolated by firm ID.
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-5">
              <Users className="h-5 w-5 text-[#1C406D]" aria-hidden="true" />
              <h3 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Invite-Only Teams</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#64748B]">
                Partners invite Partners, Managers, and Staff using expiring single-use links.
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-5">
              <FileCheck2 className="h-5 w-5 text-[#1C406D]" aria-hidden="true" />
              <h3 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Client Portals</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#64748B]">
                Clients see only their own entity records and can never browse other clients or firms.
              </p>
            </div>
            <div className="rounded-lg border border-[#E4E9F0] bg-[#F8FAFC] p-5">
              <ShieldCheck className="h-5 w-5 text-[#1C406D]" aria-hidden="true" />
              <h3 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Verified Access</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-[#64748B]">
                Firebase ID tokens, verified email claims, and Firestore security rules guard every action.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E9F0] bg-[#F6F8FB]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 py-6 text-[12px] text-[#64748B] sm:flex-row sm:px-6 lg:px-8">
          <span>FirmOS — Practice Operations for Chartered Accountants</span>
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            Invite-only onboarding for team members and clients
          </span>
        </div>
      </footer>
    </div>
  );
}
