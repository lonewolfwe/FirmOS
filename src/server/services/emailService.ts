import { serverConfig } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

export interface InvitationEmailParams {
  to: string;
  firmName: string;
  roleLabel: string;
  inviterName: string;
  inviteUrl: string;
  expiresAtIso: string;
  clientName?: string | null;
}

export interface EmailDeliveryResult {
  delivered: boolean;
  provider: 'resend' | 'none';
  reason?: string;
}

export function isEmailProviderConfigured(): boolean {
  return Boolean(serverConfig.resendApiKey && serverConfig.emailFrom);
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendInvitationEmail(
  params: InvitationEmailParams
): Promise<EmailDeliveryResult> {
  if (!serverConfig.resendApiKey || !serverConfig.emailFrom) {
    return {
      delivered: false,
      provider: 'none',
      reason: 'EMAIL_PROVIDER_NOT_CONFIGURED',
    };
  }

  const expiryDate = new Date(params.expiresAtIso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const safeFirm = escapeHtml(params.firmName);
  const safeRole = escapeHtml(params.roleLabel);
  const safeInviter = escapeHtml(params.inviterName);
  const safeClient = params.clientName ? escapeHtml(params.clientName) : null;
  const safeUrl = escapeHtml(params.inviteUrl);

  const subject = `Invitation to join ${params.firmName} on FirmOS`;
  const text = [
    `You have been invited by ${params.inviterName} to join ${params.firmName} on FirmOS as ${params.roleLabel}${params.clientName ? ` for ${params.clientName}` : ''}.`,
    '',
    `Accept your single-use invitation (valid until ${expiryDate}):`,
    params.inviteUrl,
    '',
    'You must sign in or create an account using this exact email address and verify it before access is granted.',
  ].join('\n');

  const html = `
    <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#F6F8FB;color:#0F172A;">
      <div style="background:#FFFFFF;border:1px solid #E4E9F0;border-radius:8px;padding:28px;">
        <p style="margin:0 0 12px;font-size:12px;font-weight:600;letter-spacing:0.06em;color:#64748B;">FIRMOS INVITATION</p>
        <h1 style="margin:0 0 12px;font-size:20px;color:#0B1F3A;">Join ${safeFirm}</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">
          ${safeInviter} has invited you to join <strong>${safeFirm}</strong> on FirmOS as <strong>${safeRole}</strong>${safeClient ? ` for <strong>${safeClient}</strong>` : ''}.
        </p>
        <p style="margin:24px 0;">
          <a href="${safeUrl}" style="display:inline-block;background:#0B1F3A;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:6px;">
            Accept Invitation
          </a>
        </p>
        <p style="margin:0 0 8px;font-size:12px;color:#64748B;">
          This single-use link expires on ${escapeHtml(expiryDate)}. You must verify this email address before workspace access is granted.
        </p>
      </div>
    </div>
  `.trim();

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${serverConfig.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: serverConfig.emailFrom,
        to: [params.to],
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      logger.warn('Invitation email provider rejected request', {
        provider: 'resend',
        status: response.status,
      });
      return {
        delivered: false,
        provider: 'resend',
        reason: `PROVIDER_HTTP_${response.status}`,
      };
    }

    return {
      delivered: true,
      provider: 'resend',
    };
  } catch (error) {
    logger.warn('Invitation email delivery failed', {
      provider: 'resend',
      reason: error instanceof Error ? error.message : 'Unknown error',
    });
    return {
      delivered: false,
      provider: 'resend',
      reason: 'PROVIDER_REQUEST_FAILED',
    };
  }
}
