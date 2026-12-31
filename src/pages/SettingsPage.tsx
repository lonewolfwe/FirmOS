import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Users } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ROLE_LABELS } from '../lib/permissions';
import {
  apiGetCurrentFirm,
  apiUpdateCurrentFirm,
  type FirmDetailsResponse,
} from '../services/onboardingApi';

export function SettingsPage() {
  const { role, availableFirms, switchFirm, refreshVerificationStatus } = useAuth();
  const isPartner = role === 'partner';

  const [details, setDetails] = useState<FirmDetailsResponse | null>(null);
  const [name, setName] = useState('');
  const [registrationNo, setRegistrationNo] = useState('');
  const [firmEmail, setFirmEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [officeAddress, setOfficeAddress] = useState('');
  const [financialYear, setFinancialYear] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadFirm = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiGetCurrentFirm();
      setDetails(data);
      setName(data.name);
      setRegistrationNo(data.registrationNo);
      setFirmEmail(data.firmEmail);
      setContactPhone(data.contactPhone);
      setOfficeAddress(data.officeAddress);
      setFinancialYear(data.financialYear);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load firm settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFirm();
  }, [loadFirm]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!isPartner) return;
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const updated = await apiUpdateCurrentFirm({
        name: name.trim(),
        registrationNo: registrationNo.trim(),
        firmEmail: firmEmail.trim(),
        contactPhone: contactPhone.trim(),
        officeAddress: officeAddress.trim(),
        financialYear: financialYear.trim(),
      });
      setDetails(updated);
      await refreshVerificationStatus();
      setNotice('Firm profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update firm profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">Settings</h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Manage your active CA firm workspace profile, email delivery status, and memberships.
          </p>
        </div>

        <Link
          to="/team"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-[13px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          Manage Team &amp; Invites
        </Link>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-[13px] text-[#991B1B]">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2.5 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-[13px] text-[#166534]">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      <section className="rounded-lg border border-[#E4E9F0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#0B1F3A]">Firm Profile</h2>
        {loading ? (
          <p className="mt-4 text-[13px] text-[#64748B]">Loading firm profile…</p>
        ) : (
          <form onSubmit={handleSave} className="mt-5 grid max-w-2xl gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="set-firm-name" className="block text-[13px] font-medium text-[#334155]">
                Firm name
              </label>
              <input
                id="set-firm-name"
                type="text"
                disabled={!isPartner}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            <div>
              <label htmlFor="set-reg-no" className="block text-[13px] font-medium text-[#334155]">
                Registration number (FRN)
              </label>
              <input
                id="set-reg-no"
                type="text"
                disabled={!isPartner}
                value={registrationNo}
                onChange={(e) => setRegistrationNo(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 font-mono text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            <div>
              <label htmlFor="set-fy" className="block text-[13px] font-medium text-[#334155]">
                Financial year
              </label>
              <input
                id="set-fy"
                type="text"
                disabled={!isPartner}
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            <div>
              <label htmlFor="set-email" className="block text-[13px] font-medium text-[#334155]">
                Firm email
              </label>
              <input
                id="set-email"
                type="email"
                disabled={!isPartner}
                value={firmEmail}
                onChange={(e) => setFirmEmail(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            <div>
              <label htmlFor="set-phone" className="block text-[13px] font-medium text-[#334155]">
                Contact number
              </label>
              <input
                id="set-phone"
                type="tel"
                disabled={!isPartner}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="set-address" className="block text-[13px] font-medium text-[#334155]">
                Office address
              </label>
              <textarea
                id="set-address"
                rows={3}
                disabled={!isPartner}
                value={officeAddress}
                onChange={(e) => setOfficeAddress(e.target.value)}
                className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px] disabled:bg-[#F8FAFC]"
              />
            </div>

            {isPartner && (
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 rounded-md bg-[#0B1F3A] px-5 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                >
                  {saving ? 'Saving…' : 'Save Firm Profile'}
                </button>
              </div>
            )}
          </form>
        )}
      </section>

      <section className="rounded-lg border border-[#E4E9F0] bg-white p-6">
        <h2 className="text-[16px] font-semibold text-[#0B1F3A]">Invitation Email Delivery</h2>
        <p className="mt-2 text-[13px] text-[#475569]">
          {details?.emailProviderConfigured
            ? 'Email provider (Resend) is configured. Team and client invitations are sent by email automatically.'
            : 'No email provider is configured yet. To enable automated invitation emails, set RESEND_API_KEY, EMAIL_FROM, and APP_URL on the server. Until then, FirmOS provides single-use copyable invite links.'}
        </p>
      </section>

      {availableFirms.length > 1 && (
        <section className="rounded-lg border border-[#E4E9F0] bg-white p-6">
          <h2 className="text-[16px] font-semibold text-[#0B1F3A]">Your Firm Memberships</h2>
          <div className="mt-4 divide-y divide-[#F1F5F9] rounded-md border border-[#E4E9F0]">
            {availableFirms.map((firm) => (
              <div key={firm.firmId} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <div>
                  <p className="font-medium text-[#0F172A]">{firm.firmName}</p>
                  <p className="text-[12px] text-[#64748B]">{ROLE_LABELS[firm.role]}</p>
                </div>
                {details?.firmId === firm.firmId ? (
                  <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-medium text-[#166534]">
                    Active
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void switchFirm(firm.firmId).then(() => loadFirm())}
                    className="h-8 rounded-md border border-[#CBD5E1] bg-white px-3 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                  >
                    Switch workspace
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
