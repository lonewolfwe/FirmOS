import { Router } from 'express';
import { getHealthHandler } from '../controllers/healthController.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const healthRouter = Router();

healthRouter.get('/health', asyncHandler(getHealthHandler));
