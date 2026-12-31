import fs from 'node:fs/promises';
import path from 'node:path';
import { serverConfig } from '../config/env.ts';
import { logger } from '../utils/logger.ts';

interface FirebaseAppletConfig {
  projectId?: string;
  firestoreDatabaseId?: string;
}

export type DatabaseHealthState =
  | 'reachable'
  | 'unreachable'
  | 'unconfigured';

export interface DatabaseHealthResult {
  provider: 'firestore';
  configured: boolean;
  reachable: boolean;
  status: DatabaseHealthState;
  projectId: string | null;
  databaseId: string | null;
  message: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

async function loadFirebaseConfig(): Promise<FirebaseAppletConfig | null> {
  if (cachedConfig) return cachedConfig;

  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  try {
    const raw = await fs.readFile(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || !parsed.firestoreDatabaseId) {
      return null;
    }
    cachedConfig = {
      projectId: parsed.projectId,
      firestoreDatabaseId: parsed.firestoreDatabaseId,
    };
    return cachedConfig;
  } catch {
    return null;
  }
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthResult> {
  const config = await loadFirebaseConfig();
  if (!config || !config.projectId || !config.firestoreDatabaseId) {
    return {
      provider: 'firestore',
      configured: false,
      reachable: false,
      status: 'unconfigured',
      projectId: null,
      databaseId: null,
      message: 'Database configuration file is missing or incomplete.',
    };
  }

  const endpoint =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}` +
    `/databases/${encodeURIComponent(config.firestoreDatabaseId)}/documents/test/connection`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      signal: AbortSignal.timeout(serverConfig.dbCheckTimeoutMs),
    });

    // HTTP 403 confirms the Firestore database endpoint is live and enforcing security rules.
    if (response.ok || response.status === 403 || response.status === 404) {
      return {
        provider: 'firestore',
        configured: true,
        reachable: true,
        status: 'reachable',
        projectId: config.projectId,
        databaseId: config.firestoreDatabaseId,
        message:
          response.status === 403
            ? 'Firestore endpoint is reachable and protected by security rules.'
            : 'Firestore endpoint is reachable.',
      };
    }

    return {
      provider: 'firestore',
      configured: true,
      reachable: false,
      status: 'unreachable',
      projectId: config.projectId,
      databaseId: config.firestoreDatabaseId,
      message: `Firestore health probe returned unexpected status ${response.status}.`,
    };
  } catch (error) {
    logger.warn('Database health check failed', {
      reason: error instanceof Error ? error.message : 'Unknown network error',
    });
    return {
      provider: 'firestore',
      configured: true,
      reachable: false,
      status: 'unreachable',
      projectId: config.projectId,
      databaseId: config.firestoreDatabaseId,
      message: 'Unable to reach Firestore endpoint from the backend container.',
    };
  }
}
