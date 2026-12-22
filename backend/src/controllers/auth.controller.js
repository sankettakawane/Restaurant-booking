import * as authService from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const result = await authService.registerUser(req.body);
  return sendSuccess(res, result, 201);
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.loginUser(req.body);
  return sendSuccess(res, result, 200);
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logoutUser(req.user.id);
  return sendSuccess(res, { message: 'Logged out successfully' }, 200);
});

export const getMe = asyncHandler(async (req, res) => {
  const user = await authService.getUserProfile(req.user.id);
  return sendSuccess(res, { user }, 200);
});

export const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateUserProfile(req.user.id, req.body);
  return sendSuccess(res, { user }, 200);
});

export const changePassword = asyncHandler(async (req, res) => {
  const result = await authService.changeUserPassword(req.user.id, req.body);
  return sendSuccess(res, result, 200);
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await authService.requestPasswordReset(req.body.email);
  return sendSuccess(res, result, 200);
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await authService.resetUserPassword(req.body);
  return sendSuccess(res, result, 200);
});
