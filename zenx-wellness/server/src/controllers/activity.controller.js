import { asyncHandler } from '../middleware/asyncHandler.js';
import { assertDietitianOwnsClient } from '../utils/scope.js';
import { findUserById } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import * as activities from '../models/Activity.js';

async function scopeClient(req, id) {
  const clientId = req.user.role === 'client' ? req.user.id : id;
  if (!clientId) throw ApiError.badRequest('Choose a client');
  await assertDietitianOwnsClient(req, clientId);
  const client = await findUserById(clientId);
  if (client.role !== 'client') throw ApiError.badRequest('Choose a client account');
  return clientId;
}
export const list = asyncHandler(async (req,res) => res.json(await activities.listActivities(req.user.companyId)));
export const create = asyncHandler(async (req,res) => res.status(201).json(await activities.saveActivity(null,req.user.companyId,req.user.id,req.body)));
export const update = asyncHandler(async (req,res) => {
  const result = await activities.saveActivity(req.params.id,req.user.companyId,req.user.id,req.body);
  if (!result) throw ApiError.notFound('Activity not found, or shared activity: make a copy first');
  res.json(result);
});
export const assignments = asyncHandler(async (req,res) => {
  const clientId = await scopeClient(req,req.query.client);
  res.json(await activities.listActivityAssignments(req.user.companyId,clientId,req.query.from,req.query.to));
});
export const assign = asyncHandler(async (req,res) => {
  await scopeClient(req,req.body.client);
  const activity = await activities.findActivity(req.body.activityId,req.user.companyId);
  if (!activity) throw ApiError.notFound('Activity not found');
  res.status(201).json(await activities.assignActivity(req.user.companyId,req.user.id,activity,req.body));
});
export const setStatus = asyncHandler(async (req,res) => {
  const assignment = await activities.findAssignment(req.params.id,req.user.companyId);
  if (!assignment || assignment.client !== req.user.id) throw ApiError.notFound();
  await activities.updateActivityStatus(assignment._id,req.user.companyId,req.user.id,req.body.status,req.body.feedback);
  res.json({ ok:true });
});
export const remove = asyncHandler(async (req,res) => {
  const assignment = await activities.findAssignment(req.params.id,req.user.companyId);
  if (!assignment) throw ApiError.notFound();
  await scopeClient(req,assignment.client);
  await activities.removeActivityAssignment(assignment._id,req.user.companyId);
  res.status(204).send();
});
