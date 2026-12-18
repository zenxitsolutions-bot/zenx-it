import { z } from 'zod';
import { planRecipeOverrideSchema } from './plan.schema.js';

// A review action may replace one client's food, never dates, other meals or a saved template.
export const resolvePlanSwapSchema = z.object({
  expectedUpdatedAt: z.string().datetime(),
  recipe: z.string().trim().min(1).nullable().optional(),
  customTitle: z.string().trim().min(1).max(255).nullable().optional(),
  recipeOverride: planRecipeOverrideSchema,
  servings: z.number().positive().max(50),
  notes: z.string().max(4000).nullable().optional(),
}).strict().superRefine((data, context) => {
  if (Boolean(data.recipe) === Boolean(data.customTitle)) context.addIssue({ code: 'custom', path: ['recipe'], message: 'Choose a recipe or enter a replacement food name.' });
  if (!data.recipe && data.recipeOverride) context.addIssue({ code: 'custom', path: ['recipeOverride'], message: 'Recipe customization requires a catalog recipe.' });
});
