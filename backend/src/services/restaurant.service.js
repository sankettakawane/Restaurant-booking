import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { UPLOADS_DIR } from '../config/upload.js';
import { ROLES } from '../constants/roles.js';
import { Restaurant } from '../models/Restaurant.js';
import { Table } from '../models/Table.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';
import { getOperatingHoursMinutes } from '../utils/time.js';

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function generateUniqueSlug(name) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'restaurant';
  const suffix = crypto.randomBytes(3).toString('hex');
  const candidate = `${base}-${suffix}`;
  const exists = await Restaurant.exists({ slug: candidate });
  return exists ? `${base}-${crypto.randomBytes(5).toString('hex')}` : candidate;
}

export async function assertRestaurantOwnership(restaurantId, user) {
  if (!mongoose.isValidObjectId(restaurantId)) {
    throw new AppError('Invalid restaurant ID', 400, 'INVALID_ID');
  }

  const restaurant = await Restaurant.findById(restaurantId);
  if (!restaurant) {
    throw new AppError('Restaurant not found', 404, 'RESTAURANT_NOT_FOUND');
  }

  if (user.role !== ROLES.SUPER_ADMIN && restaurant.ownerId.toString() !== user.id) {
    throw new AppError(
      'You do not have permission to manage this restaurant',
      403,
      'FORBIDDEN_RESTAURANT_ACCESS'
    );
  }

  return restaurant;
}

export async function listPublicRestaurants(query) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 12, maxLimit: 50 });
  const filter = { isActive: true };

  if (query.priceRange) {
    filter.priceRange = query.priceRange;
  }

  if (query.cuisine) {
    filter.cuisineTypes = { $regex: new RegExp(`^${escapeRegex(query.cuisine)}$`, 'i') };
  }

  if (query.location) {
    const locRegex = new RegExp(escapeRegex(query.location), 'i');
    filter.$or = [
      { 'address.city': locRegex },
      { 'address.state': locRegex },
      { 'address.country': locRegex },
    ];
  }

  if (query.search) {
    const searchRegex = new RegExp(escapeRegex(query.search), 'i');
    const searchOr = [
      { name: searchRegex },
      { description: searchRegex },
      { cuisineTypes: searchRegex },
      { 'address.city': searchRegex },
    ];
    if (filter.$or) {
      filter.$and = [{ $or: filter.$or }, { $or: searchOr }];
      delete filter.$or;
    } else {
      filter.$or = searchOr;
    }
  }

  const [restaurants, total] = await Promise.all([
    Restaurant.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Restaurant.countDocuments(filter),
  ]);

  return {
    restaurants,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getPublicRestaurantByIdOrSlug(idOrSlug) {
  const query = mongoose.isValidObjectId(idOrSlug)
    ? { _id: idOrSlug, isActive: true }
    : { slug: idOrSlug.toLowerCase(), isActive: true };

  const restaurant = await Restaurant.findOne(query).lean();
  if (!restaurant) {
    throw new AppError('Restaurant not found', 404, 'RESTAURANT_NOT_FOUND');
  }

  const tablesSummary = await Table.aggregate([
    { $match: { restaurantId: restaurant._id, isActive: true } },
    {
      $group: {
        _id: '$tableType',
        count: { $sum: 1 },
        maxCapacity: { $max: '$capacity' },
      },
    },
  ]);

  const similarRestaurants = await Restaurant.find({
    _id: { $ne: restaurant._id },
    isActive: true,
    $or: [
      { cuisineTypes: { $in: restaurant.cuisineTypes } },
      { 'address.city': restaurant.address.city },
    ],
  })
    .sort({ createdAt: -1 })
    .limit(4)
    .select('name slug description cuisineTypes priceRange address images')
    .lean();

  return {
    restaurant,
    similarRestaurants,
    seatingSummary: tablesSummary.map((item) => ({
      tableType: item._id,
      count: item.count,
      maxCapacity: item.maxCapacity,
    })),
  };
}

export async function listOwnerRestaurants(ownerId, query = {}) {
  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 20, maxLimit: 100 });
  const filter = { ownerId };

  const [restaurants, total] = await Promise.all([
    Restaurant.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Restaurant.countDocuments(filter),
  ]);

  const restaurantIds = restaurants.map((r) => r._id);
  const tableCounts = await Table.aggregate([
    { $match: { restaurantId: { $in: restaurantIds } } },
    {
      $group: {
        _id: '$restaurantId',
        totalTables: { $sum: 1 },
        activeTables: { $sum: { $cond: ['$isActive', 1, 0] } },
      },
    },
  ]);

  const countsMap = new Map(tableCounts.map((c) => [c._id.toString(), c]));
  const enriched = restaurants.map((r) => {
    const counts = countsMap.get(r._id.toString()) || { totalTables: 0, activeTables: 0 };
    return { ...r, totalTables: counts.totalTables, activeTables: counts.activeTables };
  });

  return {
    restaurants: enriched,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getOwnerRestaurantById(restaurantId, user) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  return restaurant.toJSON();
}

export async function createRestaurant(ownerId, payload) {
  const slug = await generateUniqueSlug(payload.name);
  const restaurant = await Restaurant.create({
    ...payload,
    ownerId,
    slug,
  });
  return restaurant.toJSON();
}

export async function updateRestaurant(restaurantId, user, updates) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);

  const nextOpening = updates.openingTime ?? restaurant.openingTime;
  const nextClosing = updates.closingTime ?? restaurant.closingTime;
  const { openMinutes, closeMinutes } = getOperatingHoursMinutes(nextOpening, nextClosing);
  if (closeMinutes <= openMinutes) {
    throw new AppError(
      'closingTime must be later than openingTime',
      400,
      'INVALID_OPERATING_HOURS'
    );
  }

  if (updates.address) {
    restaurant.address = {
      ...restaurant.address.toObject(),
      ...updates.address,
    };
    delete updates.address;
  }

  Object.assign(restaurant, updates);
  await restaurant.save();
  return restaurant.toJSON();
}

export async function setRestaurantStatus(restaurantId, user, isActive) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  restaurant.isActive = isActive;
  await restaurant.save();
  return restaurant.toJSON();
}

export async function addRestaurantImages(restaurantId, user, files) {
  if (!files || files.length === 0) {
    throw new AppError('At least one image file is required', 400, 'NO_FILES_UPLOADED');
  }

  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const newPaths = files.map((file) => `/uploads/${file.filename}`);
  restaurant.images.push(...newPaths);
  await restaurant.save();

  return restaurant.toJSON();
}

export async function addRestaurantMenuImages(restaurantId, user, files, category = 'Menu') {
  if (!files || files.length === 0) {
    throw new AppError('At least one menu image file is required', 400, 'NO_FILES_UPLOADED');
  }

  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const uploadedPages = files.map((file) => ({
    imagePath: `/uploads/${file.filename}`,
    category,
  }));
  restaurant.menuPages.push(...uploadedPages);
  restaurant.menuImages.push(...uploadedPages.map((page) => page.imagePath));
  await restaurant.save();
  return restaurant.toJSON();
}

async function removeRestaurantImageFromField(restaurantId, user, imagePath, field) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const imageList = restaurant[field];
  const index = imageList.indexOf(imagePath);
  if (index === -1) {
    throw new AppError('Image not found on this restaurant', 404, 'IMAGE_NOT_FOUND');
  }

  imageList.splice(index, 1);
  await restaurant.save();

  if (imagePath.startsWith('/uploads/')) {
    const filename = path.basename(imagePath);
    const fullPath = path.resolve(UPLOADS_DIR, filename);
    if (fullPath.startsWith(UPLOADS_DIR)) {
      await fs.unlink(fullPath).catch(() => {});
    }
  }

  return restaurant.toJSON();
}

export function removeRestaurantImage(restaurantId, user, imagePath) {
  return removeRestaurantImageFromField(restaurantId, user, imagePath, 'images');
}

export async function removeRestaurantMenuImage(restaurantId, user, imagePath) {
  const restaurant = await assertRestaurantOwnership(restaurantId, user);
  const legacyIndex = restaurant.menuImages.indexOf(imagePath);
  if (legacyIndex === -1) {
    throw new AppError('Menu image not found on this restaurant', 404, 'IMAGE_NOT_FOUND');
  }

  restaurant.menuImages.splice(legacyIndex, 1);
  restaurant.menuPages = restaurant.menuPages.filter((page) => page.imagePath !== imagePath);
  await restaurant.save();

  if (imagePath.startsWith('/uploads/')) {
    const filename = path.basename(imagePath);
    const fullPath = path.resolve(UPLOADS_DIR, filename);
    if (fullPath.startsWith(UPLOADS_DIR)) {
      await fs.unlink(fullPath).catch(() => {});
    }
  }

  return restaurant.toJSON();
}
