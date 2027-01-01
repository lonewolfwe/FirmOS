import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { serverConfig } from '../config/env.ts';
import { AppError } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';

export interface StorageConfigurationStatus {
  provider: 'supabase';
  configured: boolean;
  ready: boolean;
  bucketName: string | null;
  credentialsConfigured: boolean;
  bucketExists: boolean | null;
  isPrivate: boolean | null;
  reason: string | null;
  setupInstructions: string[];
  maxUploadBytes: number;
  signedUrlTtlSeconds: number;
}

export interface SignedDownloadUrlResult {
  url: string;
  expiresInSeconds: number;
  expiresAt: string;
}

const DEFAULT_BUCKET_NAME = 'firmos-documents';
const BUCKET_NAME_PATTERN = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const OBJECT_PATH_PATTERN =
  /^firms\/[a-zA-Z0-9_-]+\/clients\/[a-zA-Z0-9_-]+\/requirements\/[a-zA-Z0-9_-]+\/documents\/[a-zA-Z0-9_-]+$/;

let cachedClientKey: string | null = null;
let cachedClient: SupabaseClient | null = null;

function resolveSupabaseConfig(): {
  url: string | null;
  serviceRoleKey: string | null;
  bucketName: string;
} {
  // Always read server-side env vars only; never use VITE_* or browser-exposed keys.
  const url = process.env.SUPABASE_URL?.trim() || serverConfig.supabaseUrl || null;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || serverConfig.supabaseServiceRoleKey || null;
  const bucketName =
    process.env.SUPABASE_STORAGE_BUCKET?.trim() ||
    serverConfig.supabaseStorageBucket ||
    DEFAULT_BUCKET_NAME;

  return { url, serviceRoleKey, bucketName };
}

function validateSupabaseUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    // Allow plain HTTP only for local Supabase CLI development instances.
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getSupabaseAdminClient(url: string, serviceRoleKey: string): SupabaseClient {
  const key = `${url}::${serviceRoleKey.length}:${serviceRoleKey.slice(-4)}`;
  if (cachedClient && cachedClientKey === key) {
    return cachedClient;
  }
  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  cachedClientKey = key;
  return cachedClient;
}

function buildSetupInstructions(bucketName: string): string[] {
  return [
    'Create a Supabase project (free tier works for development) at https://supabase.com.',
    `Open Supabase Dashboard → Storage → create a PRIVATE bucket named "${bucketName}" (keep "Public bucket" turned OFF).`,
    'Open Project Settings → API and copy your Project URL and service_role key.',
    'Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SUPABASE_STORAGE_BUCKET in your server-side environment secrets (never prefix with VITE_ or expose in browser code).',
    'Restart the FirmOS server and click Refresh to verify the private bucket connection.',
  ];
}

function sanitizeStorageErrorMessage(raw: unknown): string {
  const msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === 'object' && raw !== null && 'message' in raw
        ? String((raw as { message?: unknown }).message ?? '')
        : '';
  // Never echo keys or long tokens in logs or error text.
  return msg
    .replace(/eyJ[a-zA-Z0-9._-]+/g, '[redacted-token]')
    .replace(/sb_secret_[a-zA-Z0-9._-]+/g, '[redacted-secret]')
    .slice(0, 200);
}

export function assertSafeObjectPath(storagePath: string): void {
  if (
    !storagePath ||
    storagePath.includes('..') ||
    storagePath.startsWith('/') ||
    storagePath.includes('\\') ||
    !OBJECT_PATH_PATTERN.test(storagePath)
  ) {
    throw new AppError('Invalid storage object path.', 400, 'INVALID_STORAGE_PATH');
  }
}

export async function getStorageStatus(options?: {
  probeBucket?: boolean;
}): Promise<StorageConfigurationStatus> {
  const { url, serviceRoleKey, bucketName } = resolveSupabaseConfig();
  const isValidBucketName = BUCKET_NAME_PATTERN.test(bucketName);
  const setupInstructions = buildSetupInstructions(
    isValidBucketName ? bucketName : DEFAULT_BUCKET_NAME
  );
  const credentialsConfigured = Boolean(url && serviceRoleKey);

  if (!isValidBucketName) {
    return {
      provider: 'supabase',
      configured: false,
      ready: false,
      bucketName: null,
      credentialsConfigured,
      bucketExists: false,
      isPrivate: null,
      reason: 'SUPABASE_STORAGE_BUCKET is invalid. Use a valid lowercase bucket name (e.g., firmos-documents).',
      setupInstructions,
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }

  if (!url || !serviceRoleKey) {
    const missing: string[] = [];
    if (!url) missing.push('SUPABASE_URL');
    if (!serviceRoleKey) missing.push('SUPABASE_SERVICE_ROLE_KEY');
    return {
      provider: 'supabase',
      configured: false,
      ready: false,
      bucketName,
      credentialsConfigured: false,
      bucketExists: null,
      isPrivate: null,
      reason: `Supabase Storage is not configured. Missing server environment variable(s): ${missing.join(', ')}.`,
      setupInstructions,
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }

  if (!validateSupabaseUrl(url)) {
    return {
      provider: 'supabase',
      configured: false,
      ready: false,
      bucketName,
      credentialsConfigured: true,
      bucketExists: null,
      isPrivate: null,
      reason: 'SUPABASE_URL must be a valid HTTPS URL (or localhost HTTP for local development).',
      setupInstructions,
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }

  if (serviceRoleKey.startsWith('sb_publishable_')) {
    return {
      provider: 'supabase',
      configured: false,
      ready: false,
      bucketName,
      credentialsConfigured: false,
      bucketExists: null,
      isPrivate: null,
      reason:
        'SUPABASE_SERVICE_ROLE_KEY must be your server-side secret / service_role key (not a publishable key).',
      setupInstructions,
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }

  if (!options?.probeBucket) {
    return {
      provider: 'supabase',
      configured: true,
      ready: true,
      bucketName,
      credentialsConfigured: true,
      bucketExists: null,
      isPrivate: null,
      reason: null,
      setupInstructions: [],
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }

  const client = getSupabaseAdminClient(url, serviceRoleKey);
  try {
    const { data, error } = await client.storage.getBucket(bucketName);
    if (error || !data) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: unknown }).statusCode)
          : 0;
      const errText = sanitizeStorageErrorMessage(error).toLowerCase();

      if (
        statusCode === 404 ||
        errText.includes('not found') ||
        errText.includes('does not exist')
      ) {
        return {
          provider: 'supabase',
          configured: true,
          ready: false,
          bucketName,
          credentialsConfigured: true,
          bucketExists: false,
          isPrivate: null,
          reason: `Private Supabase Storage bucket "${bucketName}" does not exist yet.`,
          setupInstructions,
          maxUploadBytes: serverConfig.maxDocumentUploadBytes,
          signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
        };
      }

      if (
        statusCode === 401 ||
        statusCode === 403 ||
        errText.includes('invalid') ||
        errText.includes('unauthorized') ||
        errText.includes('jwt')
      ) {
        return {
          provider: 'supabase',
          configured: true,
          ready: false,
          bucketName,
          credentialsConfigured: false,
          bucketExists: null,
          isPrivate: null,
          reason:
            'Supabase Storage rejected the server credentials. Verify SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
          setupInstructions,
          maxUploadBytes: serverConfig.maxDocumentUploadBytes,
          signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
        };
      }

      return {
        provider: 'supabase',
        configured: true,
        ready: false,
        bucketName,
        credentialsConfigured: true,
        bucketExists: null,
        isPrivate: null,
        reason: 'Unable to verify the Supabase Storage bucket right now. Check connectivity and configuration.',
        setupInstructions,
        maxUploadBytes: serverConfig.maxDocumentUploadBytes,
        signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
      };
    }

    if (data.public === true) {
      return {
        provider: 'supabase',
        configured: true,
        ready: false,
        bucketName,
        credentialsConfigured: true,
        bucketExists: true,
        isPrivate: false,
        reason: `Security requirement: Supabase bucket "${bucketName}" is currently PUBLIC. Switch it to Private in Supabase Storage before uploading confidential documents.`,
        setupInstructions,
        maxUploadBytes: serverConfig.maxDocumentUploadBytes,
        signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
      };
    }

    return {
      provider: 'supabase',
      configured: true,
      ready: true,
      bucketName,
      credentialsConfigured: true,
      bucketExists: true,
      isPrivate: true,
      reason: null,
      setupInstructions: [],
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  } catch (err) {
    logger.warn('Supabase Storage bucket probe failed', {
      reason: sanitizeStorageErrorMessage(err),
    });
    return {
      provider: 'supabase',
      configured: true,
      ready: false,
      bucketName,
      credentialsConfigured: true,
      bucketExists: null,
      isPrivate: null,
      reason: 'Unable to reach Supabase Storage to verify bucket readiness.',
      setupInstructions,
      maxUploadBytes: serverConfig.maxDocumentUploadBytes,
      signedUrlTtlSeconds: serverConfig.storageDownloadUrlTtlSeconds,
    };
  }
}

async function getReadyBucketClient(): Promise<{
  client: SupabaseClient;
  bucketName: string;
}> {
  const status = await getStorageStatus({ probeBucket: true });
  if (!status.ready || !status.bucketName) {
    throw new AppError(
      status.reason ?? 'Supabase Storage is not configured yet. Complete setup before uploading or downloading documents.',
      503,
      'STORAGE_NOT_CONFIGURED'
    );
  }
  const { url, serviceRoleKey } = resolveSupabaseConfig();
  if (!url || !serviceRoleKey) {
    throw new AppError(
      'Supabase Storage server credentials are missing.',
      503,
      'STORAGE_NOT_CONFIGURED'
    );
  }
  return {
    client: getSupabaseAdminClient(url, serviceRoleKey),
    bucketName: status.bucketName,
  };
}

export async function uploadObjectToStorage(params: {
  storagePath: string;
  buffer: Buffer;
  contentType: string;
  metadata?: Record<string, string>;
}): Promise<void> {
  assertSafeObjectPath(params.storagePath);
  const { client, bucketName } = await getReadyBucketClient();

  try {
    const { error } = await client.storage.from(bucketName).upload(params.storagePath, params.buffer, {
      contentType: params.contentType,
      cacheControl: 'private, no-store',
      upsert: false, // Never silently overwrite an existing versioned object.
    });

    if (error) {
      logger.warn('Supabase Storage upload failed', {
        reason: sanitizeStorageErrorMessage(error),
      });
      const errText = sanitizeStorageErrorMessage(error).toLowerCase();
      if (errText.includes('bucket') && errText.includes('not found')) {
        throw new AppError(
          `Private Supabase bucket "${bucketName}" does not exist. Create it before uploading.`,
          503,
          'STORAGE_NOT_CONFIGURED'
        );
      }
      throw new AppError(
        'Unable to store the uploaded document right now. Please try again.',
        502,
        'STORAGE_UPLOAD_FAILED'
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Supabase Storage upload threw unexpected error', {
      reason: sanitizeStorageErrorMessage(error),
    });
    throw new AppError(
      'Unable to store the uploaded document right now. Please try again.',
      502,
      'STORAGE_UPLOAD_FAILED'
    );
  }
}

export async function downloadObjectFromStorage(storagePath: string): Promise<Buffer> {
  assertSafeObjectPath(storagePath);
  const { client, bucketName } = await getReadyBucketClient();

  try {
    const { data, error } = await client.storage.from(bucketName).download(storagePath);
    if (error || !data) {
      const statusCode =
        typeof error === 'object' && error !== null && 'statusCode' in error
          ? Number((error as { statusCode?: unknown }).statusCode)
          : 0;
      const errText = sanitizeStorageErrorMessage(error).toLowerCase();
      if (statusCode === 404 || errText.includes('not found')) {
        throw new AppError(
          'Document binary was not found in storage.',
          404,
          'STORAGE_OBJECT_NOT_FOUND'
        );
      }
      logger.warn('Supabase Storage download failed', {
        reason: sanitizeStorageErrorMessage(error),
      });
      throw new AppError(
        'Unable to retrieve the document file right now.',
        502,
        'STORAGE_DOWNLOAD_FAILED'
      );
    }

    const arrayBuffer = await data.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Supabase Storage download threw unexpected error', {
      reason: sanitizeStorageErrorMessage(error),
    });
    throw new AppError(
      'Unable to retrieve the document file right now.',
      502,
      'STORAGE_DOWNLOAD_FAILED'
    );
  }
}

export async function createSignedDownloadUrl(params: {
  storagePath: string;
  fileName: string;
  mode: 'preview' | 'download';
  ttlSeconds?: number;
}): Promise<SignedDownloadUrlResult> {
  assertSafeObjectPath(params.storagePath);
  const { client, bucketName } = await getReadyBucketClient();

  const requestedTtl = params.ttlSeconds ?? serverConfig.storageDownloadUrlTtlSeconds;
  // Strictly enforce short-lived expiring signed URLs (60s – 15 min max).
  const effectiveTtl = Math.max(60, Math.min(900, Math.floor(requestedTtl)));

  try {
    const { data, error } = await client.storage
      .from(bucketName)
      .createSignedUrl(params.storagePath, effectiveTtl, {
        download: params.mode === 'download' ? params.fileName : undefined,
      });

    if (error || !data?.signedUrl) {
      logger.warn('Supabase signed URL generation failed', {
        reason: sanitizeStorageErrorMessage(error),
      });
      throw new AppError(
        'Unable to generate a secure document access link right now.',
        502,
        'STORAGE_SIGNED_URL_FAILED'
      );
    }

    return {
      url: data.signedUrl,
      expiresInSeconds: effectiveTtl,
      expiresAt: new Date(Date.now() + effectiveTtl * 1000).toISOString(),
    };
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Supabase signed URL generation threw unexpected error', {
      reason: sanitizeStorageErrorMessage(error),
    });
    throw new AppError(
      'Unable to generate a secure document access link right now.',
      502,
      'STORAGE_SIGNED_URL_FAILED'
    );
  }
}

export async function deleteObjectFromStorage(storagePath: string): Promise<void> {
  assertSafeObjectPath(storagePath);
  const { client, bucketName } = await getReadyBucketClient();

  try {
    const { error } = await client.storage.from(bucketName).remove([storagePath]);
    if (error) {
      const errText = sanitizeStorageErrorMessage(error).toLowerCase();
      if (errText.includes('not found')) {
        return;
      }
      logger.warn('Supabase Storage delete failed', {
        reason: sanitizeStorageErrorMessage(error),
      });
      throw new AppError(
        'Unable to remove the document binary from storage right now.',
        502,
        'STORAGE_DELETE_FAILED'
      );
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    logger.warn('Supabase Storage delete threw unexpected error', {
      reason: sanitizeStorageErrorMessage(error),
    });
    throw new AppError(
      'Unable to remove the document binary from storage right now.',
      502,
      'STORAGE_DELETE_FAILED'
    );
  }
}
