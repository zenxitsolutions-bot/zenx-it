import { z } from 'zod';
import { PLAN_DURATIONS } from '../constants/planDurations.js';

// Major currency units; the resulting minor-unit fee must fit billing's money limit.
// Nullable defaults keep older memberships usable without inventing a price or term.
const amount = z.number().finite().min(0).max(10000000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 0.000001, 'Use at most two decimal places')
  .nullable().optional();
const duration = z.enum(PLAN_DURATIONS).nullable().optional();

export const createProgramPlanSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional(),
  amount,
  duration,
});

export const updateProgramPlanSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  active: z.boolean().optional(),
  amount,
  duration,
});
