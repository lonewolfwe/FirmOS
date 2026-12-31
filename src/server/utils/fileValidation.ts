import crypto from 'node:crypto';
import { AppError } from './errors.ts';

export type AllowedDocumentMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

const EXTENSION_TO_MIME: Record<string, AllowedDocumentMimeType> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
};

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export interface ValidatedUploadFile {
  originalFileName: string;
  extension: string;
  mimeType: AllowedDocumentMimeType;
  sizeBytes: number;
  sha256: string;
}

/**
 * Sanitizes an untrusted client filename for display metadata only.
 * Storage paths never incorporate untrusted filenames.
 */
export function sanitizeDisplayFileName(rawName: string): string {
  const stripped = rawName
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .split('/')
    .pop() ?? '';

  // Remove control characters and leading dots that mimic hidden/traversal names.
  const cleaned = stripped
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/^\.+/, '')
    .trim();

  if (!cleaned) {
    throw new AppError('A valid filename is required.', 400, 'INVALID_FILE_NAME');
  }

  return cleaned.slice(0, 240);
}

export function buildSafeStoragePath(params: {
  firmId: string;
  clientId: string;
  requirementId: string;
  documentId: string;
}): string {
  const { firmId, clientId, requirementId, documentId } = params;
  for (const [label, value] of Object.entries({ firmId, clientId, requirementId, documentId })) {
    if (!ID_PATTERN.test(value)) {
      throw new AppError(`Invalid ${label} for storage path.`, 400, 'INVALID_STORAGE_PATH');
    }
  }
  return `firms/${firmId}/clients/${clientId}/requirements/${requirementId}/documents/${documentId}`;
}

function getLowerExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  if (idx <= 0 || idx === fileName.length - 1) return '';
  return fileName.slice(idx).toLowerCase();
}

function looksLikeExecutableOrScript(buffer: Buffer): boolean {
  if (buffer.length < 2) return false;
  // Windows PE / MZ executable
  if (buffer[0] === 0x4d && buffer[1] === 0x5a) return true;
  // Linux ELF binary
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    return true;
  }
  // Shell script shebang
  if (buffer[0] === 0x23 && buffer[1] === 0x21) return true;
  // ZIP / JAR / APK / Office macro container
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
    (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
  ) {
    return true;
  }
  // HTML / SVG / XML script masquerading as document
  const headText = buffer.subarray(0, Math.min(buffer.length, 256)).toString('utf-8').trimStart().toLowerCase();
  if (
    headText.startsWith('<!doctype html') ||
    headText.startsWith('<html') ||
    headText.startsWith('<svg') ||
    headText.startsWith('<script') ||
    headText.startsWith('<?xml')
  ) {
    return true;
  }
  return false;
}

function detectMimeByMagicBytes(buffer: Buffer): AllowedDocumentMimeType | null {
  // PDF: %PDF-
  if (
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return 'application/pdf';
  }

  // JPEG: FF D8 FF
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  return null;
}

function validateStructure(buffer: Buffer, mimeType: AllowedDocumentMimeType): void {
  if (mimeType === 'application/pdf') {
    if (buffer.length < 32) {
      throw new AppError('The uploaded PDF file appears to be empty or corrupted.', 400, 'CORRUPTED_FILE');
    }
    const tail = buffer.subarray(Math.max(0, buffer.length - 4096)).toString('latin1');
    if (!tail.includes('%%EOF')) {
      throw new AppError(
        'The uploaded PDF file is incomplete or corrupted (missing PDF end marker).',
        400,
        'CORRUPTED_FILE'
      );
    }
    return;
  }

  if (mimeType === 'image/jpeg') {
    if (buffer.length < 16) {
      throw new AppError('The uploaded JPEG image appears to be incomplete or corrupted.', 400, 'CORRUPTED_FILE');
    }
    const tail = buffer.subarray(Math.max(0, buffer.length - 64));
    let hasEoi = false;
    for (let i = tail.length - 2; i >= 0; i -= 1) {
      if (tail[i] === 0xff && tail[i + 1] === 0xd9) {
        hasEoi = true;
        break;
      }
    }
    if (!hasEoi) {
      throw new AppError(
        'The uploaded JPEG image appears to be truncated or corrupted.',
        400,
        'CORRUPTED_FILE'
      );
    }
    return;
  }

  if (mimeType === 'image/png') {
    if (buffer.length < 33) {
      throw new AppError('The uploaded PNG image appears to be incomplete or corrupted.', 400, 'CORRUPTED_FILE');
    }
    const tail = buffer.subarray(Math.max(0, buffer.length - 64)).toString('latin1');
    if (!tail.includes('IEND')) {
      throw new AppError(
        'The uploaded PNG image appears to be truncated or corrupted.',
        400,
        'CORRUPTED_FILE'
      );
    }
  }
}

export function validateUploadedDocument(input: {
  rawFileName: string;
  declaredMimeType?: string | null;
  buffer: Buffer;
  maxBytes: number;
}): ValidatedUploadFile {
  const originalFileName = sanitizeDisplayFileName(input.rawFileName);
  const extension = getLowerExtension(originalFileName);
  const expectedFromExt = EXTENSION_TO_MIME[extension];

  if (!expectedFromExt) {
    throw new AppError(
      'Unsupported file type. Only PDF, JPG, JPEG, and PNG files are accepted.',
      400,
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  if (!input.buffer || input.buffer.length === 0) {
    throw new AppError('Empty files cannot be uploaded.', 400, 'EMPTY_FILE');
  }

  if (input.buffer.length > input.maxBytes) {
    const limitMb = Math.round((input.maxBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(
      `File exceeds the maximum allowed upload size of ${limitMb} MB.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  if (looksLikeExecutableOrScript(input.buffer)) {
    throw new AppError(
      'Executable, archive, or script files are strictly prohibited.',
      400,
      'DISALLOWED_FILE_SIGNATURE'
    );
  }

  const detectedMime = detectMimeByMagicBytes(input.buffer);
  if (!detectedMime) {
    throw new AppError(
      'File content does not match a valid PDF, JPEG, or PNG signature.',
      400,
      'INVALID_FILE_SIGNATURE'
    );
  }

  if (detectedMime !== expectedFromExt) {
    throw new AppError(
      `File extension (${extension}) does not match the actual file content (${detectedMime}).`,
      400,
      'FILE_TYPE_MISMATCH'
    );
  }

  if (input.declaredMimeType) {
    const normalizedDeclared = input.declaredMimeType.trim().toLowerCase().split(';')[0];
    // Treat empty/generic application/octet-stream as unspecified; reject explicit mismatches.
    if (
      normalizedDeclared &&
      normalizedDeclared !== 'application/octet-stream' &&
      normalizedDeclared !== detectedMime &&
      !(normalizedDeclared === 'image/jpg' && detectedMime === 'image/jpeg')
    ) {
      throw new AppError(
        `Declared MIME type (${normalizedDeclared}) does not match the actual file content (${detectedMime}).`,
        400,
        'MIME_TYPE_MISMATCH'
      );
    }
  }

  validateStructure(input.buffer, detectedMime);

  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');

  return {
    originalFileName,
    extension,
    mimeType: detectedMime,
    sizeBytes: input.buffer.length,
    sha256,
  };
}
