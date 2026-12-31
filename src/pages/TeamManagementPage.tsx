import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  MailPlus,
  RefreshCw,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ROLE_LABELS } from '../lib/permissions';
import type { UserRole } from '../types/auth';
import {
  apiCancelInvitation,
  apiCreateInvitation,
  apiListInvitations,
  apiListMembers,
  apiResendInvitation,
  apiUpdateMember,
  type CreatedInvitationResponse,
  type FirmInvitationRecord,
  type FirmMemberRecord,
} from '../services/onboardingApi';

export function TeamManagementPage() {
  const { uid, role: currentRole, firmName } = useAuth();
  const isPartner = currentRole === 'partner';

  const [members, setMembers] = useState<FirmMemberRecord[]>([]);
  const [invitations, setInvitations] = useState<FirmInvitationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'partner' | 'manager' | 'staff'>('manager');
  const [submitting, setSubmitting] = useState(false);
  const [latestInvite, setLatestInvite] = useState<CreatedInvitationResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const loadTeamData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [memberList, inviteList] = await Promise.all([
        apiListMembers(),
        apiListInvitations(),
      ]);
      setMembers(memberList);
      setInvitations(inviteList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load team records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTeamData();
  }, [loadTeamData]);

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  };

  const handleCreateInvite = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const created = await apiCreateInvitation({
        email: inviteEmail.trim(),
        inviteeName: inviteName.trim() || undefined,
        role: inviteRole,
      });
      setLatestInvite(created);
      setInviteEmail('');
      setInviteName('');
      setInviteOpen(false);
      setNotice(
        created.emailDelivery.delivered
          ? `Invitation emailed to ${created.invitedEmail}.`
          : `Invitation created for ${created.invitedEmail}. No email provider is configured—copy the single-use link below.`
      );
      await loadTeamData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async (invitationId: string) => {
    setError(null);
    setNotice(null);
    try {
      const updated = await apiResendInvitation(invitationId);
      setLatestInvite(updated);
      setNotice(
        updated.emailDelivery.delivered
          ? `New invitation emailed to ${updated.invitedEmail}.`
          : `Invitation link rotated for ${updated.invitedEmail}. Copy the updated link below.`
      );
      await loadTeamData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend invitation.');
    }
  };

  const handleCancel = async (invitationId: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiCancelInvitation(invitationId);
      setNotice('Pending invitation cancelled and link invalidated.');
      await loadTeamData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel invitation.');
    }
  };

  const handleRoleChange = async (member: FirmMemberRecord, nextRole: UserRole) => {
    if (nextRole === member.role) return;
    setError(null);
    setNotice(null);
    try {
      await apiUpdateMember(member.userId, { role: nextRole });
      setNotice(`Updated ${member.displayName} to ${ROLE_LABELS[nextRole]}.`);
      await loadTeamData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member role.');
    }
  };

  const handleToggleActive = async (member: FirmMemberRecord) => {
    setError(null);
    setNotice(null);
    try {
      await apiUpdateMember(member.userId, { active: !member.active });
      setNotice(
        member.active
          ? `Deactivated ${member.displayName}.`
          : `Reactivated ${member.displayName}.`
      );
      await loadTeamData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update member status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">
            Team Management
          </h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Manage Partners, Managers, Staff, and pending invitations for{' '}
            <span className="font-medium text-[#0F172A]">{firmName || 'your firm'}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadTeamData()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          {isPartner && (
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52]"
            >
              <MailPlus className="h-4 w-4" aria-hidden="true" />
              Invite Team Member
            </button>
          )}
        </div>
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

      {latestInvite && (
        <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#92400E]">
                Single-use invitation link for {latestInvite.invitedEmail}
              </p>
              <p className="mt-0.5 text-[12px] text-[#92400E]/90">
                {latestInvite.emailDelivery.delivered
                  ? 'Delivered by email provider. You can also copy the link below if needed.'
                  : 'Email delivery provider is not configured (set RESEND_API_KEY and EMAIL_FROM). Share this single-use link securely with the recipient.'}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="max-w-full truncate rounded border border-[#FCD34D] bg-white px-2.5 py-1.5 font-mono text-[12px] text-[#0F172A]">
                  {latestInvite.inviteUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyInvite(latestInvite.inviteUrl)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-3 text-[12px] font-medium text-white hover:bg-[#122E52]"
                >
                  {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUrl ? 'Copied' : 'Copy link'}
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLatestInvite(null)}
              className="rounded p-1 text-[#92400E] hover:bg-[#FEF3C7]"
              aria-label="Dismiss invitation link"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Firm Members */}
      <section className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
        <div className="border-b border-[#E4E9F0] px-5 py-4">
          <h2 className="text-[15px] font-semibold text-[#0B1F3A]">
            Firm Members ({members.length})
          </h2>
          {!isPartner && (
            <p className="mt-0.5 text-[12px] text-[#64748B]">
              Only Partners can invite team members, change roles, or deactivate accounts.
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E9F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                <th className="px-5 py-3">Member</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                {isPartner && <th className="px-5 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading && members.length === 0 ? (
                <tr>
                  <td colSpan={isPartner ? 4 : 3} className="px-5 py-8 text-center text-[#64748B]">
                    Loading firm members…
                  </td>
                </tr>
              ) : members.length === 0 ? (
                <tr>
                  <td colSpan={isPartner ? 4 : 3} className="px-5 py-8 text-center text-[#64748B]">
                    No members found.
                  </td>
                </tr>
              ) : (
                members.map((member) => {
                  const isSelf = member.userId === uid;
                  return (
                    <tr key={member.userId} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#0F172A]">
                          {member.displayName} {isSelf && <span className="text-[11px] text-[#64748B]">(You)</span>}
                        </p>
                        <p className="font-mono text-[12px] text-[#64748B]">
                          {member.email || member.userId}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {isPartner && member.role !== 'client' ? (
                          <select
                            aria-label={`Role for ${member.displayName}`}
                            value={member.role}
                            onChange={(e) => void handleRoleChange(member, e.target.value as UserRole)}
                            className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2 text-[12px] font-medium text-[#0F172A]"
                          >
                            <option value="partner">Partner</option>
                            <option value="manager">Manager</option>
                            <option value="staff">Staff</option>
                          </select>
                        ) : (
                          <span className="font-medium text-[#334155]">
                            {ROLE_LABELS[member.role]}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium ${
                            member.active
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : 'bg-[#FEE2E2] text-[#991B1B]'
                          }`}
                        >
                          {member.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {isPartner && (
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleToggleActive(member)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
                          >
                            {member.active ? (
                              <>
                                <UserX className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                                Reactivate
                              </>
                            )}
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invitations */}
      <section className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
        <div className="border-b border-[#E4E9F0] px-5 py-4">
          <h2 className="text-[15px] font-semibold text-[#0B1F3A]">
            Invitations ({invitations.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E9F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                <th className="px-5 py-3">Invitee</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">Expires</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {invitations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#64748B]">
                    No invitations created yet.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => {
                  const canManage = isPartner || inv.role === 'client';
                  return (
                    <tr key={inv.invitationId} className="hover:bg-[#F8FAFC]">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#0F172A]">
                          {inv.inviteeName || inv.clientName || inv.invitedEmail}
                        </p>
                        <p className="font-mono text-[12px] text-[#64748B]">{inv.invitedEmail}</p>
                      </td>
                      <td className="px-5 py-3.5 text-[#334155]">
                        {ROLE_LABELS[inv.role]}
                        {inv.clientName ? ` · ${inv.clientName}` : ''}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                            inv.status === 'accepted'
                              ? 'bg-[#DCFCE7] text-[#166534]'
                              : inv.status === 'pending'
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[12px] text-[#64748B]">
                        {inv.expiresAt
                          ? new Date(inv.expiresAt).toLocaleDateString('en-IN', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            })
                          : '—'}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {inv.status === 'pending' && canManage ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleResend(inv.invitationId)}
                              className="h-8 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                            >
                              Resend
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCancel(inv.invitationId)}
                              className="h-8 rounded-md border border-[#FECACA] bg-white px-2.5 text-[12px] font-medium text-[#B91C1C] hover:bg-[#FEF2F2]"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#94A3B8]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Invite modal */}
      {inviteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-[440px] rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#0B1F3A]">Invite Team Member</h2>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Single-use invitation links expire after 7 days and lock the recipient to the assigned role.
            </p>

            <form onSubmit={handleCreateInvite} className="mt-5 space-y-4">
              <div>
                <label htmlFor="team-invite-name" className="block text-[13px] font-medium text-[#334155]">
                  Full name (optional)
                </label>
                <input
                  id="team-invite-name"
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Priya Deshmukh"
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="team-invite-email" className="block text-[13px] font-medium text-[#334155]">
                  Email address *
                </label>
                <input
                  id="team-invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="member@yourfirm.in"
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="team-invite-role" className="block text-[13px] font-medium text-[#334155]">
                  Assigned role *
                </label>
                <select
                  id="team-invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'partner' | 'manager' | 'staff')}
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                >
                  <option value="manager">Manager</option>
                  <option value="staff">Staff</option>
                  <option value="partner">Partner</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setInviteOpen(false)}
                  className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                >
                  {submitting ? 'Creating…' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
