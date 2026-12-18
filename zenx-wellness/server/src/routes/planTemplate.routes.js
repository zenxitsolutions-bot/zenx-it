import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { blockIfMustChangePassword } from '../middleware/blockIfMustChangePassword.js';
import { requirePermission } from '../middleware/permissions.js';
import { validate } from '../middleware/validate.js';
import { createTemplateSchema, updateTemplateSchema, assignTemplateSchema } from '../schemas/planTemplate.schema.js';
import { getTemplates, postTemplate, patchTemplate, assignTemplate } from '../controllers/planTemplate.controller.js';

export const planTemplateRouter = Router();
planTemplateRouter.use(authenticate, blockIfMustChangePassword, authorize('admin', 'dietitian'), requirePermission('diet_plans.view'));
planTemplateRouter.get('/', getTemplates);
planTemplateRouter.post('/assign', requirePermission('diet_plans.edit', 'diet_plans.publish'), validate(assignTemplateSchema), assignTemplate);
planTemplateRouter.post('/', requirePermission('diet_plans.edit'), validate(createTemplateSchema), postTemplate);
planTemplateRouter.patch('/:id', requirePermission('diet_plans.edit'), validate(updateTemplateSchema), patchTemplate);
