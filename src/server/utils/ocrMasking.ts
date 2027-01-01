/**
 * Utilities for redacting and masking sensitive Indian tax/identity numbers
 * before persisting extracted OCR text or displaying it in UI/logs.
 */

// Matches 12-digit Aadhaar-like numbers with optional spaces or hyphens
// (avoids matching long numeric strings embedded inside larger identifiers).
const AADHAAR_PATTERN = /\b([2-9]\d{3})[\s-]?(\d{4})[\s-]?(\d{4})\b/g;

// Matches PAN format: 5 letters, 4 digits, 1 letter
const PAN_EXACT_PATTERN = /^[A-Z]{5}\d{4}[A-Z]$/;

/**
 * Permanently redacts full 12-digit Aadhaar numbers inside arbitrary OCR text
 * so full Aadhaar numbers are never stored or displayed unnecessarily.
 */
export function redactAadhaarNumbers(text: string): string {
  return text.replace(AADHAAR_PATTERN, 'XXXX-XXXX-$3');
}

/**
 * Masks an Aadhaar number to show only the last 4 digits.
 */
export function maskAadhaarNumber(raw: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return null;
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

/**
 * Masks a bank account number to show only the last 4 digits.
 */
export function maskBankAccountNumber(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned.length <= 4) return 'XXXX';
  return `${'X'.repeat(Math.min(cleaned.length - 4, 10))}${cleaned.slice(-4)}`;
}

/**
 * Masks a PAN number for low-exposure summaries (e.g. ABCDE****F).
 */
export function maskPanNumber(raw: string | null): string | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (!PAN_EXACT_PATTERN.test(upper)) return '**********';
  return `${upper.slice(0, 5)}****${upper.slice(9)}`;
}

/**
 * Cleans raw OCR text, strips control characters, redacts full Aadhaar numbers,
 * and enforces strict byte/character bounds for Firestore safety.
 */
export function sanitizeExtractedText(raw: string, maxChars = 50000): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  const redacted = redactAadhaarNumbers(cleaned);
  return redacted.length > maxChars ? `${redacted.slice(0, maxChars)}\n…[truncated]` : redacted;
}
