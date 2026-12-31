import { CalendarClock, FolderOpen, LogOut, ShieldCheck } from 'lucide-react';
import { FirmLogo } from '../components/layout/FirmLogo';
import { useAuth } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';

export function ClientWorkspacePage() {
  const { displayName, email, firmId, clientId, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F172A]">
      <header className="border-b border-[#E4E9F0] bg-white">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <FirmLogo variant="dark" />
            <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">
              /
            </span>
            <span className="hidden text-[13px] font-medium text-[#475569] sm:inline">
              Client Workspace
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-[13px] font-semibold text-[#0F172A]">{displayName}</p>
              <p className="text-[11px] text-[#64748B]">{email ?? 'Client account'}</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#0B1F3A] transition-colors hover:bg-[#F6F8FB]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] space-y-6 px-4 py-8 sm:px-6">
        <div className="border-b border-[#E4E9F0] pb-5">
          <p className="font-mono text-[11px] font-medium uppercase tracking-[0.04em] text-[#64748B]">
            Isolated Client Portal
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.025em] text-[#0B1F3A]">
            Welcome, {displayName}
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-[#475569]">
            This workspace is restricted strictly to your organization&apos;s compliance records. Firm-wide data and other client entities are never accessible from this account.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <ShieldCheck className="h-5 w-5 text-[#0B1F3A]" aria-hidden="true" />
            <h2 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Access Scope</h2>
            <p className="mt-1 font-mono text-[12px] text-[#475569]">
              Firm: {firmId ?? 'Pending'}
            </p>
            <p className="mt-0.5 font-mono text-[12px] text-[#475569]">
              Client: {clientId ?? 'Pending'}
            </p>
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <FolderOpen className="h-5 w-5 text-[#0B1F3A]" aria-hidden="true" />
            <h2 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Document Submissions</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
              Document requests, uploads, and submission statuses will appear here once Phase 5 &amp; 6 are enabled.
            </p>
          </div>

          <div className="rounded-lg border border-[#E4E9F0] bg-white p-5">
            <CalendarClock className="h-5 w-5 text-[#0B1F3A]" aria-hidden="true" />
            <h2 className="mt-3 text-[14px] font-semibold text-[#0B1F3A]">Compliance Deadlines</h2>
            <p className="mt-1 text-[13px] leading-relaxed text-[#64748B]">
              Upcoming statutory due dates and firm notifications for your entity will be listed here.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
