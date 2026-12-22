import { Review } from '../models/Review.js';
import { Restaurant } from '../models/Restaurant.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export async function listRestaurantReviews(restaurantId, query = {}) {
  const restaurantExists = await Restaurant.exists({ _id: restaurantId, isActive: true });
  if (!restaurantExists) {
    throw new AppError('Restaurant not found or currently inactive', 404, 'RESTAURANT_NOT_FOUND');
  }

  const { page, limit, skip } = parsePagination(query, { page: 1, limit: 10, maxLimit: 50 });
  const filter = { restaurantId };
  const restaurant = await Restaurant.findById(restaurantId).select('_id').lean();
  const [reviews, total, summary] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'name')
      .lean(),
    Review.countDocuments(filter),
    Review.aggregate([
      { $match: { restaurantId: restaurant._id } },
      { $group: { _id: null, averageRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
  ]);

  return {
    reviews,
    summary: {
      averageRating: summary[0]?.averageRating || 0,
      count: summary[0]?.count || 0,
    },
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createRestaurantReview(restaurantId, userId, payload) {
  const restaurantExists = await Restaurant.exists({ _id: restaurantId, isActive: true });
  if (!restaurantExists) {
    throw new AppError('Restaurant not found or currently inactive', 404, 'RESTAURANT_NOT_FOUND');
  }

  try {
    const review = await Review.create({ ...payload, restaurantId, userId });
    await review.populate('userId', 'name');
    return review.toJSON();
  } catch (error) {
    if (error.code === 11000) {
      throw new AppError('You have already reviewed this restaurant', 409, 'REVIEW_ALREADY_EXISTS');
    }
    throw error;
  }
}
