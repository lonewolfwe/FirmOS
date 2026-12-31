import dotenv from 'dotenv';

dotenv.config();

export interface ServerConfig {
  port: number;
  host: string;
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  corsOrigins: string[];
  dbCheckTimeoutMs: number;
}

function parsePort(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? '3000', 10);
  if (Number.isNaN(parsed) || parsed < 1 || parsed > 65535) {
    return 3000;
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

const nodeEnv = parseNodeEnv(process.env.NODE_ENV);

export const serverConfig: ServerConfig = {
  port: parsePort(process.env.PORT),
  host: '0.0.0.0',
  nodeEnv,
  isProduction: nodeEnv === 'production',
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  dbCheckTimeoutMs: 4000,
};
