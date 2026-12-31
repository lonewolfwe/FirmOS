import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  port: number;
  host: string;
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  corsOrigins: string[];
  dbCheckTimeoutMs: number;
  appUrl: string | null;
  resendApiKey: string | null;
  emailFrom: string | null;
  maxDocumentUploadBytes: number;
  supabaseUrl: string | null;
  supabaseServiceRoleKey: string | null;
  supabaseStorageBucket: string;
  storageDownloadUrlTtlSeconds: number;
}

function parsePort(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? '3000', 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 65535) {
    return 3000;
  }
  return parsed;
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number
): number {
  const parsed = Number.parseInt(raw ?? '', 10);
  if (Number.isNaN(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function parseNodeEnv(raw: string | undefined): ServerConfig['nodeEnv'] {
  if (raw === 'production') return 'production';
  if (raw === 'test') return 'test';
  return 'development';
}

function parseOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');
}

function cleanOptional(raw: string | undefined): string | null {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

const nodeEnv = parseNodeEnv(process.env.NODE_ENV);

export const serverConfig: ServerConfig = {
  port: parsePort(process.env.PORT),
  host: '0.0.0.0',
  nodeEnv,
  isProduction: nodeEnv === 'production',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  dbCheckTimeoutMs: 6000,
  appUrl: cleanOptional(process.env.APP_URL),
  resendApiKey: cleanOptional(process.env.RESEND_API_KEY),
  emailFrom: cleanOptional(process.env.EMAIL_FROM),
  maxDocumentUploadBytes: parseBoundedInt(
    process.env.MAX_DOCUMENT_UPLOAD_BYTES,
    10 * 1024 * 1024, // 10 MB default
    1024 * 64,
    25 * 1024 * 1024
  ),
  supabaseUrl: cleanOptional(process.env.SUPABASE_URL),
  supabaseServiceRoleKey: cleanOptional(process.env.SUPABASE_SERVICE_ROLE_KEY),
  supabaseStorageBucket: cleanOptional(process.env.SUPABASE_STORAGE_BUCKET) ?? 'firmos-documents',
  storageDownloadUrlTtlSeconds: parseBoundedInt(
    process.env.STORAGE_DOWNLOAD_URL_TTL_SECONDS,
    900,
    60,
    900
  ),
};

