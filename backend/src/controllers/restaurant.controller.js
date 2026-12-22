import * as availabilityService from '../services/availability.service.js';
import * as restaurantService from '../services/restaurant.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listPublic = asyncHandler(async (req, res) => {
  const { restaurants, meta } = await restaurantService.listPublicRestaurants(req.query);
  return sendSuccess(res, { restaurants }, 200, meta);
});

export const getPublicDetail = asyncHandler(async (req, res) => {
  const data = await restaurantService.getPublicRestaurantByIdOrSlug(req.params.id);
  return sendSuccess(res, data, 200);
});

export const getAvailability = asyncHandler(async (req, res) => {
  const data = await availabilityService.getRestaurantAvailability({
    restaurantId: req.params.id,
    date: req.query.date,
    guests: req.query.guests,
  });
  return sendSuccess(res, data, 200);
});

export const listMine = asyncHandler(async (req, res) => {
  const { restaurants, meta } = await restaurantService.listOwnerRestaurants(req.user.id, req.query);
  return sendSuccess(res, { restaurants }, 200, meta);
});

export const getOwnerDetail = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.getOwnerRestaurantById(req.params.id, req.user);
  return sendSuccess(res, { restaurant }, 200);
});

export const create = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.createRestaurant(req.user.id, req.body);
  return sendSuccess(res, { restaurant }, 201);
});

export const update = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.updateRestaurant(req.params.id, req.user, req.body);
  return sendSuccess(res, { restaurant }, 200);
});

export const updateStatus = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.setRestaurantStatus(
    req.params.id,
    req.user,
    req.body.isActive
  );
  return sendSuccess(res, { restaurant }, 200);
});

export const uploadImages = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.addRestaurantImages(
    req.params.id,
    req.user,
    req.files
  );
  return sendSuccess(res, { restaurant }, 200);
});

export const uploadMenuImages = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.addRestaurantMenuImages(
    req.params.id,
    req.user,
    req.files,
    req.query.category
  );
  return sendSuccess(res, { restaurant }, 200);
});

export const removeImage = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.removeRestaurantImage(
    req.params.id,
    req.user,
    req.body.imagePath
  );
  return sendSuccess(res, { restaurant }, 200);
});

export const removeMenuImage = asyncHandler(async (req, res) => {
  const restaurant = await restaurantService.removeRestaurantMenuImage(
    req.params.id,
    req.user,
    req.body.imagePath
  );
  return sendSuccess(res, { restaurant }, 200);
});
