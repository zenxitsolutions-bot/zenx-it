import { z } from 'zod';
import { planMealSlotSchema } from './plan.schema.js';
import { MAX_PLAN_DAYS } from '../utils/calendarDate.js';
import { validTemplateDate, templateDayCount, validateTemplateMeals } from '../lib/planTemplate.js';
import { validateTemplateActivities } from '../lib/planTemplateActivities.js';

const date = z.string().refine(validTemplateDate, 'Use a real calendar date (YYYY-MM-DD)');
const content = {
  title: z.string().trim().min(1).max(255), week: date, weekEnd: date,
  meals: z.array(planMealSlotSchema).max(2000),
  activities: z.array(z.object({ day: z.string().min(1), activityId: z.string().min(1),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time (HH:mm)'),
    target: z.number().int().min(1).max(1440), sets: z.number().int().min(1).max(20),
    notes: z.string().trim().max(2000).default('') })).max(2000).optional(),
};
function check(data, context) {
  if (data.weekEnd < data.week || templateDayCount(data.week, data.weekEnd) > MAX_PLAN_DAYS) context.addIssue({ code: 'custom', path: ['weekEnd'], message: `Choose a range of 1 to ${MAX_PLAN_DAYS} days` });
  validateTemplateMeals(data, context);
  validateTemplateActivities(data, context);
  if (!data.meals.length && data.activities?.length === 0) context.addIssue({ code: 'custom', path: ['meals'], message: 'Add at least one meal or activity' });
}
export const createTemplateSchema = z.object({ ...content, sourcePlanId: z.string().min(1).optional() }).superRefine(check);
export const updateTemplateSchema = z.object({ ...content, expectedVersion: z.number().int().positive() }).superRefine(check);
export const assignTemplateSchema = z.object({
  ...content, client: z.string().min(1), dietitian: z.string().min(1).optional(),
  expectedPlanId: z.string().min(1).nullable(), expectedUpdatedAt: z.string().datetime().optional(),
  expectedMealState: z.array(z.object({ day: z.string().min(1), time: z.string().min(1), completed: z.boolean(), swapRequested: z.boolean() })).optional(),
}).superRefine((data, context) => {
  check(data, context);
  if (data.expectedPlanId && !data.expectedUpdatedAt) context.addIssue({ code: 'custom', path: ['expectedUpdatedAt'], message: 'Reload the existing plan before publishing changes' });
  if (data.expectedPlanId && !data.expectedMealState) context.addIssue({ code: 'custom', path: ['expectedMealState'], message: 'Reload the existing meals before publishing changes' });
});
