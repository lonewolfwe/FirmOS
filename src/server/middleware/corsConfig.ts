import cors, { type CorsOptions } from 'cors';
import { serverConfig } from '../config/env.ts';

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  if (serverConfig.corsOrigins.includes(origin)) return true;

  if (!serverConfig.isProduction) {
    try {
      const parsed = new URL(origin);
      return (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname.endsWith('.run.app')
      );
    } catch {
      return false;
    }
  }

  return false;
}

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error('Origin not allowed by CORS policy.'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  credentials: true,
};

export const corsMiddleware = cors(corsOptions);
