import mongoose from 'mongoose';
import { ALL_TABLE_TYPES } from '../constants/bookingStatus.js';

const tableSchema = new mongoose.Schema(
  {
    restaurantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Restaurant',
      required: true,
    },
    tableNumber: {
      type: String,
      required: [true, 'Table number/label is required'],
      trim: true,
      maxlength: [30, 'Table number cannot exceed 30 characters'],
    },
    capacity: {
      type: Number,
      required: [true, 'Table capacity is required'],
      min: [1, 'Capacity must be at least 1'],
      max: [30, 'Capacity cannot exceed 30'],
    },
    tableType: {
      type: String,
      enum: ALL_TABLE_TYPES,
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Incremented inside booking transactions to acquire a WiredTiger write lock
    // on the target table and serialize concurrent booking attempts.
    bookingLockVersion: {
      type: Number,
      default: 0,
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

tableSchema.index({ restaurantId: 1, tableNumber: 1 }, { unique: true });
tableSchema.index({ restaurantId: 1, isActive: 1, capacity: 1 });

export const Table = mongoose.model('Table', tableSchema);
