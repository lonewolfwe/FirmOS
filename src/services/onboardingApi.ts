import { auth } from '../lib/firebase';
import type { FirmSummary, PendingFirmRegistrationDraft, UserRole } from '../types/auth';

export interface EmailDeliveryStatus {
  delivered: boolean;
  provider: 'resend' | 'none';
  reason?: string;
}

export interface FirmMemberRecord {
  userId: string;
  firmId: string;
  displayName: string;
  email: string;
  role: UserRole;
  clientId: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FirmInvitationRecord {
  invitationId: string;
  firmId: string;
  firmName: string;
  invitedEmail: string;
  inviteeName: string;
  role: UserRole;
  clientId: string | null;
  clientName: string;
  status: 'pending' | 'accepted' | 'cancelled' | 'expired';
  invitedBy: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreatedInvitationResponse {
  invitationId: string;
  firmId?: string;
  invitedEmail: string;
  inviteeName?: string;
  role?: UserRole;
  clientId?: string | null;
  clientName?: string;
  status?: string;
  expiresAt: string;
  inviteUrl: string;
  emailDelivery: EmailDeliveryStatus;
}

export interface FirmClientRecord {
  clientId: string;
  firmId: string;
  clientCode: string;
  name: string;
  entityType: string;
  category: string;
  taxId: string;
  status: string;
  invitationStatus: 'none' | 'pending' | 'active';
  hasPortalAccess: boolean;
  partnerId?: string | null;
  managerId?: string | null;
  staffId?: string | null;
  email: string;
  phone: string;
  contactName: string;
  address: string;
  createdAt?: string;
}

export interface FirmDetailsResponse {
  firmId: string;
  name: string;
  registrationNo: string;
  firmEmail: string;
  contactPhone: string;
  officeAddress: string;
  officeSummary: string;
  financialYear: string;
  ownerId: string;
  availableFirms: FirmSummary[];
  emailProviderConfigured: boolean;
}

export interface ClientWorkspaceSummary {
  firmId: string;
  firmName: string;
  clientId: string;
  clientCode: string;
  clientName: string;
  entityType: string;
  category: string;
  status: string;
}

async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  forceRefreshToken = false
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in.');
  }

  const token = await user.getIdToken(forceRefreshToken);
  const response = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers ?? {}),
    },
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      (payload as { error?: { message?: string } })?.error?.message ??
      'Request failed. Please try again.';
    const err = new Error(message) as Error & { code?: string; status?: number };
    err.code = (payload as { error?: { code?: string } })?.error?.code;
    err.status = response.status;
    throw err;
  }

  return payload as T;
}

export async function apiRegisterFirm(draft: Omit<PendingFirmRegistrationDraft, 'termsAccepted' | 'savedAt'>) {
  return apiRequest<{
    alreadyProvisioned: boolean;
    firmId: string;
    firmName: string;
    role: UserRole;
    active: boolean;
  }>('/api/v1/firms/register', {
    method: 'POST',
    body: JSON.stringify(draft),
  }, true);
}

export async function apiGetCurrentFirm(): Promise<FirmDetailsResponse> {
  return apiRequest<FirmDetailsResponse>('/api/v1/firms/current');
}

export async function apiUpdateCurrentFirm(input: {
  name: string;
  registrationNo?: string;
  firmEmail?: string;
  contactPhone?: string;
  officeAddress?: string;
  officeSummary?: string;
  financialYear: string;
}): Promise<FirmDetailsResponse> {
  return apiRequest<FirmDetailsResponse>('/api/v1/firms/current', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function apiSwitchFirm(firmId: string) {
  return apiRequest<{ activeFirmId: string }>('/api/v1/firms/switch', {
    method: 'POST',
    body: JSON.stringify({ firmId }),
  });
}

export async function apiListMembers(): Promise<FirmMemberRecord[]> {
  const data = await apiRequest<{ members: FirmMemberRecord[] }>('/api/v1/team/members');
  return data.members;
}

export async function apiUpdateMember(
  memberId: string,
  input: { role?: UserRole; active?: boolean }
) {
  return apiRequest<{ userId: string; role: UserRole; active: boolean }>(
    `/api/v1/team/members/${encodeURIComponent(memberId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
}

export async function apiListInvitations(): Promise<FirmInvitationRecord[]> {
  const data = await apiRequest<{ invitations: FirmInvitationRecord[] }>('/api/v1/team/invitations');
  return data.invitations;
}

export async function apiCreateInvitation(input: {
  email: string;
  inviteeName?: string;
  role: UserRole;
  clientId?: string | null;
  clientName?: string | null;
}): Promise<CreatedInvitationResponse> {
  return apiRequest<CreatedInvitationResponse>('/api/v1/team/invitations', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function apiResendInvitation(invitationId: string): Promise<CreatedInvitationResponse> {
  return apiRequest<CreatedInvitationResponse>(
    `/api/v1/team/invitations/${encodeURIComponent(invitationId)}/resend`,
    { method: 'POST' }
  );
}

export async function apiCancelInvitation(invitationId: string) {
  return apiRequest<{ invitationId: string; status: string }>(
    `/api/v1/team/invitations/${encodeURIComponent(invitationId)}/cancel`,
    { method: 'POST' }
  );
}

export async function apiAcceptInvitation(token: string) {
  return apiRequest<{
    firmId: string;
    firmName: string;
    role: UserRole;
    clientId: string | null;
    active: boolean;
  }>('/api/v1/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({ token }),
  }, true);
}

export async function apiListClients(): Promise<FirmClientRecord[]> {
  const data = await apiRequest<{ clients: FirmClientRecord[] }>('/api/v1/clients');
  return data.clients;
}

export async function apiCreateClient(input: {
  name: string;
  entityType: string;
  category: string;
  email?: string;
  phone?: string;
  contactName?: string;
  address?: string;
  taxId?: string;
  assignedUserId?: string;
  assignedRole?: 'manager' | 'staff';
  sendInvite?: boolean;
}) {
  return apiRequest<{
    client: FirmClientRecord;
    invitation: CreatedInvitationResponse | null;
  }>('/api/v1/clients', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function apiInviteClient(
  clientId: string,
  input: { email: string; contactName?: string; clientName?: string }
): Promise<CreatedInvitationResponse> {
  return apiRequest<CreatedInvitationResponse>(
    `/api/v1/clients/${encodeURIComponent(clientId)}/invite`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export async function apiGetClientWorkspace(): Promise<ClientWorkspaceSummary> {
  const data = await apiRequest<{ workspace: ClientWorkspaceSummary }>('/api/v1/workspace');
  return data.workspace;
}
