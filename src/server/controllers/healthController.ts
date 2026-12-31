import type { Request, Response } from 'express';
import { serverConfig } from '../config/env.ts';
import { checkDatabaseHealth } from '../services/databaseService.ts';

export async function getHealthHandler(_req: Request, res: Response): Promise<void> {
  const database = await checkDatabaseHealth();
  const isHealthy = database.configured && database.reachable;

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    service: 'firmos-api',
    version: 'v1',
    timestamp: new Date().toISOString(),
    environment: serverConfig.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    database,
  });
}
