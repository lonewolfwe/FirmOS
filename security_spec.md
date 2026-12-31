# FirmOS Security Specification (Phase 0 TDD)

## 1. Data Invariants

1. **Tenant Isolation (Master Gate)**: No `Client`, `Requirement`, `Document`, `Verification`, `Task`, `Notification`, or `ActivityLog` may be read or written unless the caller is an active member of `/firms/{firmId}/members/{uid}` (or a verified bootstrap admin).
2. **Client Workspace Isolation**: A member with `role == 'client'` may only read records whose `clientId` matches their `members/{uid}.clientId` and may never read another client's entities, contact PII, verifications, or activity logs.
3. **PII Isolation**: User email/phone/membership numbers live in `/users/{userId}/private/{docId}` (readable only by the owner or verified admin). Client contact email/phone live in `/firms/{firmId}/clients/{clientId}/private/{docId}` (readable only by firm staff or verified admin).
4. **Role Integrity**: Only a verified bootstrap admin (`kaustubhd239@gmail.com` with `email_verified == true` or `/admins/{uid}`) or firm owner/partner may manage `/firms/{firmId}/members/{userId}`. Users cannot self-assign `partner`, `manager`, `staff`, or admin roles.
5. **Immutable Audit & Terminal States**: `ActivityLog` entries are append-only (`update`/`delete` denied). Completed `Task` records and finalized `Verification` decisions (`verified`/`rejected`) cannot be overwritten by non-admins.
6. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` fields must equal `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars). All strings enforce `.size()` limits. All writes enforce `hasAll` + `hasOnly` (on create) and `affectedKeys().hasOnly(...)` (on update).

## 2. Adversarial Test Payloads ("Dirty Dozen")

1. **Unauthenticated Firm Read**: `GET /firms/firm_1` with `auth: null` → `PERMISSION_DENIED`.
2. **Spoofed Admin Email (unverified)**: `GET /firms/firm_1/clients/c_1` with `{ email: "kaustubhd239@gmail.com", email_verified: false }` → `PERMISSION_DENIED`.
3. **Self-Assigned Partner Role**: `CREATE /firms/firm_1/members/uid_attacker` with `{ role: "partner", ... }` by non-owner → `PERMISSION_DENIED`.
4. **Cross-Tenant Client Read**: `GET /firms/firm_1/clients/c_2` by `role: "client"` with `clientId: "c_1"` → `PERMISSION_DENIED`.
5. **Blanket List Query**: `LIST /firms/firm_1/notifications` by user `uid_a` without `where('recipientId', '==', 'uid_a')` → `PERMISSION_DENIED`.
6. **Shadow Field Injection**: `CREATE /firms/firm_1/documents/doc_1` adding `{ isVerified: true }` → `PERMISSION_DENIED`.
7. **ID Poisoning**: `CREATE /firms/firm_1/clients/<1500-char string>` → `PERMISSION_DENIED`.
8. **Value Poisoning on Update**: `UPDATE /firms/firm_1/tasks/t_1` setting `{ status: 12345 }` → `PERMISSION_DENIED`.
9. **Spoofed Timestamp**: `CREATE /firms/firm_1/tasks/t_1` with `createdAt: "2020-01-01T00:00:00Z"` → `PERMISSION_DENIED`.
10. **Immutable Owner Rewrite**: `UPDATE /firms/firm_1` changing `ownerId` → `PERMISSION_DENIED`.
11. **Activity Log Tampering**: `UPDATE /firms/firm_1/activityLogs/log_1` or `DELETE` → `PERMISSION_DENIED`.
12. **PII Leak Attempt**: `GET /users/uid_victim/private/info` by `uid_other` → `PERMISSION_DENIED`.
