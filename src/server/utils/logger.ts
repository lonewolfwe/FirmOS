export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    const entry = {
      level: 'info',
      time: new Date().toISOString(),
      message,
      ...(meta ? { meta } : {}),
    };
    console.log(JSON.stringify(entry));
  },

  warn(message: string, meta?: Record<string, unknown>): void {
    const entry = {
      level: 'warn',
      time: new Date().toISOString(),
      message,
      ...(meta ? { meta } : {}),
    };
    console.warn(JSON.stringify(entry));
  },

  error(message: string, error?: unknown): void {
    let serializedError: unknown;
    if (error instanceof Error) {
      serializedError = { name: error.name, message: error.message };
    } else if (error && typeof error === 'object') {
      serializedError = error;
    } else {
      serializedError = String(error ?? '');
    }
    const entry = {
      level: 'error',
      time: new Date().toISOString(),
      message,
      error: serializedError,
    };
    console.error(JSON.stringify(entry));
  },
};
