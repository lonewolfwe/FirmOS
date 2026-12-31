import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  CheckSquare,
  Copy,
  MailPlus,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import {
  apiCreateClient,
  apiInviteClient,
  apiListClients,
  apiListMembers,
  type CreatedInvitationResponse,
  type FirmClientRecord,
  type FirmMemberRecord,
} from '../services/onboardingApi';

export function ClientsPage() {
  const { role, firmName } = useAuth();
  const canManage = role === 'partner' || role === 'manager';

  const [clients, setClients] = useState<FirmClientRecord[]>([]);
  const [teamMembers, setTeamMembers] = useState<FirmMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [latestInvite, setLatestInvite] = useState<CreatedInvitationResponse | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [inviteTarget, setInviteTarget] = useState<FirmClientRecord | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');

  // Add client form
  const [name, setName] = useState('');
  const [entityType, setEntityType] = useState('Private Limited');
  const [category, setCategory] = useState('GST');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [address, setAddress] = useState('');
  const [taxId, setTaxId] = useState('');
  const [assignedMemberId, setAssignedMemberId] = useState('');
  const [sendInvite, setSendInvite] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const clientList = await apiListClients();
      setClients(clientList);
      if (canManage) {
        const members = await apiListMembers().catch(() => []);
        setTeamMembers(members.filter((m) => m.active && (m.role === 'manager' || m.role === 'staff')));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load clients.');
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setError('Could not copy automatically. Please copy the link manually.');
    }
  };

  const resetForm = () => {
    setName('');
    setEntityType('Private Limited');
    setCategory('GST');
    setEmail('');
    setPhone('');
    setContactName('');
    setAddress('');
    setTaxId('');
    setAssignedMemberId('');
    setSendInvite(false);
  };

  const handleAddClient = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const assigned = teamMembers.find((m) => m.userId === assignedMemberId);
      const result = await apiCreateClient({
        name: name.trim(),
        entityType,
        category,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        contactName: contactName.trim() || undefined,
        address: address.trim() || undefined,
        taxId: taxId.trim() || undefined,
        assignedUserId: assigned?.userId,
        assignedRole: assigned?.role === 'manager' || assigned?.role === 'staff' ? assigned.role : undefined,
        sendInvite: Boolean(sendInvite && email.trim()),
      });

      if (result.invitation) {
        setLatestInvite(result.invitation);
      }

      setNotice(
        result.invitation
          ? `Added "${result.client.name}" and created portal invitation for ${result.invitation.invitedEmail}.`
          : `Added client "${result.client.name}".${!email.trim() ? ' No login account created yet.' : ''}`
      );
      resetForm();
      setAddOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add client.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInviteExistingClient = async (event: FormEvent) => {
    event.preventDefault();
    if (!inviteTarget) return;
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const invitation = await apiInviteClient(inviteTarget.clientId, {
        email: inviteEmail.trim(),
        contactName: inviteTarget.contactName || inviteTarget.name,
        clientName: inviteTarget.name,
      });
      setLatestInvite(invitation);
      setNotice(
        invitation.emailDelivery.delivered
          ? `Client portal invitation emailed to ${invitation.invitedEmail}.`
          : `Client portal invitation created for ${invitation.invitedEmail}. Copy the single-use link below.`
      );
      setInviteTarget(null);
      setInviteEmail('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to invite client.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-[-0.02em] text-[#0B1F3A]">Clients</h1>
          <p className="mt-1 text-[13px] text-[#64748B]">
            Tenant-isolated client directory and portal invitations for{' '}
            <span className="font-medium text-[#0F172A]">{firmName || 'your firm'}</span>.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px] font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Client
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
                Client portal invitation link for {latestInvite.invitedEmail}
              </p>
              <p className="mt-0.5 text-[12px] text-[#92400E]/90">
                {latestInvite.emailDelivery.delivered
                  ? 'Delivered by email provider. You can also copy it below.'
                  : 'Email delivery provider is not configured. Share this single-use link securely with the client.'}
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

      <section className="overflow-hidden rounded-lg border border-[#E4E9F0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E4E9F0] bg-[#F8FAFC] text-[12px] font-medium text-[#64748B]">
                <th className="px-5 py-3">Client</th>
                <th className="px-5 py-3">Type &amp; Category</th>
                <th className="px-5 py-3">Contact</th>
                <th className="px-5 py-3">Portal Access</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading && clients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#64748B]">
                    Loading clients…
                  </td>
                </tr>
              ) : clients.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-[#64748B]">
                    No clients added yet.{canManage ? ' Click Add Client to onboard your first entity.' : ''}
                  </td>
                </tr>
              ) : (
                clients.map((client) => (
                  <tr key={client.clientId} className="hover:bg-[#F8FAFC]">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#0F172A]">{client.name}</p>
                      <p className="font-mono text-[11px] text-[#64748B]">
                        {client.clientCode}{client.taxId ? ` · ${client.taxId}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-[#334155]">
                      <p>{client.entityType}</p>
                      <p className="text-[12px] text-[#64748B]">{client.category}</p>
                    </td>
                    <td className="px-5 py-3.5 text-[#475569]">
                      <p className="font-mono text-[12px]">{client.email || '—'}</p>
                      {client.phone && <p className="text-[12px] text-[#64748B]">{client.phone}</p>}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[11px] font-medium capitalize ${
                          client.invitationStatus === 'active' || client.hasPortalAccess
                            ? 'bg-[#DCFCE7] text-[#166534]'
                            : client.invitationStatus === 'pending'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {client.invitationStatus === 'active' || client.hasPortalAccess
                          ? 'Active'
                          : client.invitationStatus === 'pending'
                            ? 'Invited'
                            : 'No login'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Link
                          to={`/requirements?clientId=${encodeURIComponent(client.clientId)}`}
                          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                        >
                          <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          Requirements
                        </Link>
                        {canManage && (
                          client.invitationStatus !== 'active' && !client.hasPortalAccess ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInviteTarget(client);
                                setInviteEmail(client.email || '');
                              }}
                              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-[12px] font-medium text-[#0B1F3A] hover:bg-[#F1F5F9]"
                            >
                              <MailPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              Invite to Portal
                            </button>
                          ) : (
                            <span className="text-[12px] text-[#94A3B8]">Connected</span>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Client Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#0B1F3A]">Add Client</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddClient} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="cli-name" className="block text-[13px] font-medium text-[#334155]">
                    Client name *
                  </label>
                  <input
                    id="cli-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Horizon Textiles Pvt Ltd"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px] focus:border-[#0B1F3A] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="cli-type" className="block text-[13px] font-medium text-[#334155]">
                    Client type
                  </label>
                  <select
                    id="cli-type"
                    value={entityType}
                    onChange={(e) => setEntityType(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px]"
                  >
                    <option>Private Limited</option>
                    <option>LLP</option>
                    <option>Partnership</option>
                    <option>Proprietorship</option>
                    <option>Individual</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cli-cat" className="block text-[13px] font-medium text-[#334155]">
                    Client category
                  </label>
                  <select
                    id="cli-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px]"
                  >
                    <option value="GST">GST</option>
                    <option value="Direct Tax">Direct Tax</option>
                    <option value="Audit">Audit</option>
                    <option value="ROC">ROC</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="cli-email" className="block text-[13px] font-medium text-[#334155]">
                    Email address (optional)
                  </label>
                  <input
                    id="cli-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="accounts@client.com"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                  />
                </div>

                <div>
                  <label htmlFor="cli-phone" className="block text-[13px] font-medium text-[#334155]">
                    Contact number
                  </label>
                  <input
                    id="cli-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                  />
                </div>

                <div>
                  <label htmlFor="cli-contact" className="block text-[13px] font-medium text-[#334155]">
                    Primary contact person
                  </label>
                  <input
                    id="cli-contact"
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Rohan Patel"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                  />
                </div>

                <div>
                  <label htmlFor="cli-taxid" className="block text-[13px] font-medium text-[#334155]">
                    Tax identifier (GSTIN / PAN)
                  </label>
                  <input
                    id="cli-taxid"
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="Optional"
                    className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 font-mono text-[13px]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="cli-addr" className="block text-[13px] font-medium text-[#334155]">
                    Address
                  </label>
                  <textarea
                    id="cli-addr"
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Office or billing address"
                    className="mt-1 w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-[13px]"
                  />
                </div>

                {teamMembers.length > 0 && (
                  <div className="sm:col-span-2">
                    <label htmlFor="cli-assigned" className="block text-[13px] font-medium text-[#334155]">
                      Assign manager or staff
                    </label>
                    <select
                      id="cli-assigned"
                      value={assignedMemberId}
                      onChange={(e) => setAssignedMemberId(e.target.value)}
                      className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-[13px]"
                    >
                      <option value="">Unassigned</option>
                      {teamMembers.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.displayName} ({m.role})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {email.trim() && (
                <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#334155]">
                  <input
                    type="checkbox"
                    checked={sendInvite}
                    onChange={(e) => setSendInvite(e.target.checked)}
                    className="h-4 w-4 rounded border-[#CBD5E1] accent-[#0B1F3A]"
                  />
                  <span>Also create a Client Portal invitation link for {email.trim()}</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[#E4E9F0] pt-4">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                >
                  {submitting ? 'Saving…' : 'Save Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invite Existing Client Modal */}
      {inviteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071527]/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-[420px] rounded-lg border border-[#E4E9F0] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#0B1F3A]">Invite Client to Portal</h2>
              <button
                type="button"
                onClick={() => setInviteTarget(null)}
                className="rounded p-1 text-[#64748B] hover:bg-[#F1F5F9]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-[12px] text-[#64748B]">
              Grant isolated Client role access for <span className="font-medium text-[#0F172A]">{inviteTarget.name}</span>.
            </p>

            <form onSubmit={handleInviteExistingClient} className="mt-4 space-y-4">
              <div>
                <label htmlFor="cli-inv-email" className="block text-[13px] font-medium text-[#334155]">
                  Client email address *
                </label>
                <input
                  id="cli-inv-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="client@company.com"
                  className="mt-1 h-10 w-full rounded-md border border-[#CBD5E1] px-3 text-[13px]"
                />
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setInviteTarget(null)}
                  className="h-9 rounded-md border border-[#CBD5E1] bg-white px-4 text-[13px] font-medium text-[#334155]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-9 rounded-md bg-[#0B1F3A] px-4 text-[13px] font-medium text-white hover:bg-[#122E52] disabled:opacity-60"
                >
                  {submitting ? 'Creating…' : 'Create Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
