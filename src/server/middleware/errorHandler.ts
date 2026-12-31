import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { serverConfig } from '../config/env.ts';
import { AppError, getSafeErrorMessage } from '../utils/errors.ts';
import { logger } from '../utils/logger.ts';

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function apiNotFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  void next;
  const statusCode = err instanceof AppError ? err.statusCode : 500;
  const code = err instanceof AppError ? err.code : 'INTERNAL_ERROR';
  const message = getSafeErrorMessage(err);

  logger.error(`Request failed: ${req.method} ${req.originalUrl}`, err);

  res.status(statusCode).json({
    error: {
      code,
      message,
      ...(serverConfig.isProduction ? {} : { environment: serverConfig.nodeEnv }),
    },
  });
}
