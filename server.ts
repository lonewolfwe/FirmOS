import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serverConfig } from './src/server/config/env.ts';
import { corsMiddleware } from './src/server/middleware/corsConfig.ts';
import { errorHandler } from './src/server/middleware/errorHandler.ts';
import { apiV1Router } from './src/server/routes/index.ts';
import { logger } from './src/server/utils/logger.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrap(): Promise<void> {
  const app = express();

  app.disable('x-powered-by');
  app.use(corsMiddleware);
  app.use(express.json({ limit: '1mb' }));

  // Versioned API routes
  app.use('/api/v1', apiV1Router);

  if (serverConfig.isProduction) {
    const distDir = path.resolve(__dirname, 'dist');
    const indexFile = path.join(distDir, 'index.html');

    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) {
          next();
          return;
        }
        res.sendFile(indexFile);
      });
    } else {
      logger.warn('Production dist directory not found; run npm run build first.');
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Centralized error handling middleware (must be registered last)
  app.use(errorHandler);

  app.listen(serverConfig.port, serverConfig.host, () => {
    logger.info(`FirmOS server listening on http://${serverConfig.host}:${serverConfig.port}`, {
      environment: serverConfig.nodeEnv,
      apiBase: '/api/v1',
    });
  });
}

bootstrap().catch((error) => {
  logger.error('Failed to start FirmOS server', error);
  process.exit(1);
});
