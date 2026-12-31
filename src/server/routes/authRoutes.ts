import { Router } from 'express';
import { getAuthMeHandler, verifyTokenHandler } from '../controllers/authController.ts';
import { attachFirmMembership, requireAuth } from '../middleware/authMiddleware.ts';
import { asyncHandler } from '../middleware/errorHandler.ts';

export const authRouter = Router();

authRouter.get('/verify', requireAuth, asyncHandler(verifyTokenHandler));
authRouter.get('/me', requireAuth, attachFirmMembership, asyncHandler(getAuthMeHandler));
