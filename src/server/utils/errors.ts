export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', isOperational = true) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    Error.captureStackTrace?.(this, AppError);
  }
}

export function getSafeErrorMessage(error: unknown, fallback = 'An unexpected server error occurred.'): string {
  if (error instanceof AppError && error.isOperational) {
    return error.message;
  }
  return fallback;
}
