import * as reviewService from '../services/review.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const list = asyncHandler(async (req, res) => {
  const result = await reviewService.listRestaurantReviews(req.params.id, req.query);
  return sendSuccess(res, result, 200);
});

export const create = asyncHandler(async (req, res) => {
  const review = await reviewService.createRestaurantReview(req.params.id, req.user.id, req.body);
  return sendSuccess(res, { review }, 201);
});
