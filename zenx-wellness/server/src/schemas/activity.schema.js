import { z } from 'zod';
import { ACTIVITY_CATEGORIES, ACTIVITY_FOCUS, ACTIVITY_MUSCLES } from '../../../shared/activityTaxonomy.js';

const text = (max) => z.string().trim().max(max);
const optionalUrl = text(1000).refine((value) => !value || /^https:\/\//i.test(value), 'Use an https URL');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, 'Invalid date');
export const activitySchema = z.object({
  name: text(160).min(2), category: z.enum(ACTIVITY_CATEGORIES),
  focus: z.array(z.enum(ACTIVITY_FOCUS)).max(4).default([]),
  muscleGroups: z.array(z.enum(ACTIVITY_MUSCLES)).max(9).default([]),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  instructions: text(8000).min(10), equipment: text(500).default('None'),
  precautions: text(2000).default(''), alternatives: text(2000).default(''),
  imageUrl: optionalUrl.default(''), videoUrl: optionalUrl.default(''),
  targetType: z.enum(['minutes', 'repetitions', 'seconds']),
  target: z.coerce.number().int().min(1).max(1440), sets: z.coerce.number().int().min(1).max(20).default(1),
});
export const activityRangeSchema = z.object({
  client: z.string().min(1).optional(),
  from: date,
  to: date,
}).refine(({ from, to }) => to >= from && (Date.parse(to) - Date.parse(from)) / 86400000 < 366, 'Choose a date range up to one year');
export const assignActivitySchema = z.object({
  client: z.string().min(1), activityId: z.string().min(1),
  dates: z.array(date).min(1).max(90), time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  target: z.coerce.number().int().min(1).max(1440), sets: z.coerce.number().int().min(1).max(20), notes: text(2000).default(''),
});
export const activityStatusSchema = z.object({
  status: z.enum(['planned', 'completed', 'skipped', 'uncomfortable']), feedback: text(1000).default(''),
});
