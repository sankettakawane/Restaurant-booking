import * as adminService from '../services/admin.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getStats = asyncHandler(async (_req, res) => {
  const stats = await adminService.getPlatformStats();
  return sendSuccess(res, stats, 200);
});

export const listUsers = asyncHandler(async (req, res) => {
  const { users, meta } = await adminService.listUsers(req.query);
  return sendSuccess(res, { users }, 200, meta);
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await adminService.updateUserStatus(
    req.params.id,
    req.user.id,
    req.body.isActive
  );
  return sendSuccess(res, { user }, 200);
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const user = await adminService.updateUserRole(req.params.id, req.user.id, req.body.role);
  return sendSuccess(res, { user }, 200);
});

export const listRestaurants = asyncHandler(async (req, res) => {
  const { restaurants, meta } = await adminService.listAllRestaurants(req.query);
  return sendSuccess(res, { restaurants }, 200, meta);
});

export const updateRestaurantStatus = asyncHandler(async (req, res) => {
  const restaurant = await adminService.setRestaurantStatusByAdmin(
    req.params.id,
    req.body.isActive
  );
  return sendSuccess(res, { restaurant }, 200);
});
