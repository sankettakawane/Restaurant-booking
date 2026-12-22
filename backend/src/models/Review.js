import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [2000, 'Review cannot exceed 2000 characters'],
      default: '',
    },
  },
  { timestamps: true }
);

reviewSchema.index({ restaurantId: 1, userId: 1 }, { unique: true });
reviewSchema.index({ restaurantId: 1, createdAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
