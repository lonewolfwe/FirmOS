import { Router } from 'express';
import { apiNotFoundHandler } from '../middleware/errorHandler.ts';
import { authRouter } from './authRoutes.ts';
import { healthRouter } from './healthRoutes.ts';
import { onboardingRouter } from './onboardingRoutes.ts';
import { requirementRouter } from './requirementRoutes.ts';
import { documentRouter } from './documentRoutes.ts';
import { ocrRouter } from './ocrRoutes.ts';

export const apiV1Router = Router();

apiV1Router.use(healthRouter);
apiV1Router.use('/auth', authRouter);
apiV1Router.use(onboardingRouter);
apiV1Router.use(requirementRouter);
apiV1Router.use(documentRouter);
apiV1Router.use(ocrRouter);
apiV1Router.use(apiNotFoundHandler);

