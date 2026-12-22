import mongoose from 'mongoose';
import { PRICE_RANGES } from '../constants/bookingStatus.js';
import { getOperatingHoursMinutes, isValidIanaTimezone } from '../utils/time.js';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, required: true, trim: true, maxlength: 200 },
    city: { type: String, required: true, trim: true, maxlength: 100 },
    state: { type: String, required: true, trim: true, maxlength: 100 },
    postalCode: { type: String, required: true, trim: true, maxlength: 20 },
    country: { type: String, required: true, trim: true, maxlength: 100, default: 'USA' },
  },
  { _id: false }
);

const restaurantSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: [true, 'Restaurant name is required'],
      trim: true,
      minlength: [2, 'Restaurant name must be at least 2 characters'],
      maxlength: [120, 'Restaurant name cannot exceed 120 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    menu: {
      type: String,
      trim: true,
      maxlength: [10000, 'Menu cannot exceed 10000 characters'],
      default: '',
    },
    menuImages: {
      type: [String],
      default: [],
    },
    menuPages: [
      {
        imagePath: { type: String, required: true },
        category: { type: String, trim: true, maxlength: 60, default: 'Menu' },
      },
    ],
    cuisineTypes: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'At least one cuisine type is required',
      },
    },
    priceRange: {
      type: String,
      enum: PRICE_RANGES,
      required: true,
    },
    address: {
      type: addressSchema,
      required: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 25,
    },
    images: {
      type: [String],
      default: [],
    },
    timezone: {
      type: String,
      required: true,
      default: 'UTC',
      validate: {
        validator: isValidIanaTimezone,
        message: 'Invalid IANA timezone identifier',
      },
    },
    operatingDays: {
      type: [Number],
      required: true,
      validate: {
        validator: (days) =>
          Array.isArray(days) &&
          days.length >= 1 &&
          days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'operatingDays must contain unique integers between 0 (Sun) and 6 (Sat)',
      },
    },
    openingTime: {
      type: String,
      required: true,
      match: [HHMM_REGEX, 'openingTime must be in HH:mm format'],
    },
    closingTime: {
      type: String,
      required: true,
      match: [HHMM_REGEX, 'closingTime must be in HH:mm format'],
      validate: {
        validator: function (val) {
          if (!this.openingTime || !HHMM_REGEX.test(this.openingTime) || !HHMM_REGEX.test(val)) {
            return true;
          }
          const { openMinutes, closeMinutes } = getOperatingHoursMinutes(this.openingTime, val);
          return closeMinutes > openMinutes;
        },
        message: 'closingTime must be later than openingTime',
      },
    },
    reservationDurationMinutes: {
      type: Number,
      required: true,
      min: 30,
      max: 240,
      default: 90,
    },
    slotIntervalMinutes: {
      type: Number,
      required: true,
      min: 15,
      max: 120,
      default: 30,
    },
    cancellationCutoffMinutes: {
      type: Number,
      required: true,
      min: 0,
      max: 1440,
      default: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

restaurantSchema.index({ ownerId: 1, isActive: 1 });
restaurantSchema.index({ isActive: 1, 'address.city': 1, priceRange: 1 });
restaurantSchema.index({ cuisineTypes: 1 });
restaurantSchema.index({
  name: 'text',
  description: 'text',
  'address.city': 'text',
  cuisineTypes: 'text',
});

export const Restaurant = mongoose.model('Restaurant', restaurantSchema);
