import express from 'express';
import { checkoutRouter, razorpayWebhook } from './routes/checkout.routes.js';
import { referralRouter } from './routes/referral.routes.js';
import { billingRouter } from './routes/billing.routes.js';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { unsafeOriginGuard } from './middleware/unsafeOriginGuard.js';
import { createApiRateLimiter } from './middleware/apiRateLimit.js';

import { env } from './config/env.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

import { activityRouter } from './routes/activity.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { userRouter } from './routes/user.routes.js';
import { enquiryRouter } from './routes/enquiry.routes.js';
import { planRouter } from './routes/plan.routes.js';
import { planTemplateRouter } from './routes/planTemplate.routes.js';
import { programPlanRouter } from './routes/programPlan.routes.js';
import { recipeRouter } from './routes/recipe.routes.js';
import { callRouter } from './routes/call.routes.js';
import { availabilityRouter } from './routes/availability.routes.js';
import { progressRouter } from './routes/progress.routes.js';
import { clientNoteRouter } from './routes/clientNote.routes.js';
import { messageRouter } from './routes/message.routes.js';
import { supportMessageRouter } from './routes/supportMessage.routes.js';
import { reportRouter } from './routes/report.routes.js';
import { insightsRouter } from './routes/insights.routes.js';
import { emailLogRouter } from './routes/emailLog.routes.js';
import { consultationScheduleRouter } from './routes/consultationSchedule.routes.js';
import { companyRouter } from './routes/company.routes.js';
import { integrationsRouter } from './routes/integrations.routes.js';
import { notificationRouter } from './routes/notification.routes.js';
import { permissionRouter } from './routes/permission.routes.js';
import { contactPrivacy } from './middleware/contactPrivacy.js';

export const app = express();

app.set('trust proxy', env.trustProxy);
app.use(helmet());
app.use(unsafeOriginGuard(env.clientOrigins));
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin / server-to-server / curl have no Origin header.
      if (!origin || env.clientOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
  })
);
morgan.token('safe-path', (req) => req.path);
app.use(morgan(':method :safe-path :status :res[content-length] - :response-time ms'));
app.post('/api/payments/razorpay/webhook/:companyId', createApiRateLimiter({ writeLimit: 6000, writeWindowMs: 60000 }), express.raw({ type: 'application/json', limit: '256kb' }), razorpayWebhook);
app.use(express.json());
app.use(cookieParser());
// Uploaded report files used to be served here as a plain, unauthenticated express.static mount —
// anyone with a URL (no login required at all) could fetch any client's uploaded document. Fixed
// (spec §2026-round2-fixes item 6): they're now served only through the permission-checked
// GET /api/reports/:id/file route (report.controller.js#getReportFile), which sits behind this
// app's normal authenticate/blockIfMustChangePassword stack like every other API route.
app.use(createApiRateLimiter());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use(contactPrivacy);

app.use('/api/auth', authRouter);
app.use('/api/billing', billingRouter);
app.use('/api/billing/checkout', checkoutRouter);
app.use('/api/referrals', referralRouter);
app.use('/api/users', userRouter);
app.use('/api/enquiries', enquiryRouter);
app.use('/api/plans', planRouter);
app.use('/api/plan-templates', planTemplateRouter);
app.use('/api/activities', activityRouter);
app.use('/api/program-plans', programPlanRouter);
app.use('/api/recipes', recipeRouter);
app.use('/api/calls', callRouter);
app.use('/api/availability', availabilityRouter);
app.use('/api/progress', progressRouter);
app.use('/api/client-notes', clientNoteRouter);
app.use('/api/messages', messageRouter);
app.use('/api/support-messages', supportMessageRouter);
app.use('/api/reports', reportRouter);
app.use('/api/insights', insightsRouter);
app.use('/api/emails', emailLogRouter);
app.use('/api/consultation-schedule', consultationScheduleRouter);
app.use('/api/company', companyRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/notifications', notificationRouter);
app.use('/api/permissions', permissionRouter);

app.use(notFoundHandler);
app.use(errorHandler);
