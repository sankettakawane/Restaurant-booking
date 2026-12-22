import { ACTIVE_BOOKING_STATUSES } from '../constants/bookingStatus.js';
import { Booking } from '../models/Booking.js';
import { Table } from '../models/Table.js';
import { AppError } from '../utils/AppError.js';
import { assertRestaurantOwnership } from './restaurant.service.js';

export async function listRestaurantTables(restaurantId, user) {
  await assertRestaurantOwnership(restaurantId, user);
  return Table.find({ restaurantId }).sort({ tableNumber: 1 }).lean();
}

export async function createTable(restaurantId, user, payload) {
  await assertRestaurantOwnership(restaurantId, user);

  const duplicate = await Table.exists({ restaurantId, tableNumber: payload.tableNumber });
  if (duplicate) {
    throw new AppError(
      `Table "${payload.tableNumber}" already exists in this restaurant`,
      409,
      'DUPLICATE_TABLE_NUMBER'
    );
  }

  const table = await Table.create({
    ...payload,
    restaurantId,
  });

  return table.toJSON();
}

export async function updateTable(restaurantId, tableId, user, updates) {
  await assertRestaurantOwnership(restaurantId, user);

  const table = await Table.findOne({ _id: tableId, restaurantId });
  if (!table) {
    throw new AppError('Table not found in this restaurant', 404, 'TABLE_NOT_FOUND');
  }

  if (updates.tableNumber && updates.tableNumber !== table.tableNumber) {
    const duplicate = await Table.exists({
      restaurantId,
      tableNumber: updates.tableNumber,
      _id: { $ne: tableId },
    });
    if (duplicate) {
      throw new AppError(
        `Table "${updates.tableNumber}" already exists in this restaurant`,
        409,
        'DUPLICATE_TABLE_NUMBER'
      );
    }
  }

  Object.assign(table, updates);
  await table.save();
  return table.toJSON();
}

export async function setTableStatus(restaurantId, tableId, user, isActive) {
  await assertRestaurantOwnership(restaurantId, user);

  const table = await Table.findOneAndUpdate(
    { _id: tableId, restaurantId },
    { isActive },
    { new: true }
  );

  if (!table) {
    throw new AppError('Table not found in this restaurant', 404, 'TABLE_NOT_FOUND');
  }

  return table.toJSON();
}

export async function deleteTable(restaurantId, tableId, user) {
  await assertRestaurantOwnership(restaurantId, user);

  const table = await Table.findOne({ _id: tableId, restaurantId });
  if (!table) {
    throw new AppError('Table not found in this restaurant', 404, 'TABLE_NOT_FOUND');
  }

  const hasActiveFutureBooking = await Booking.exists({
    restaurantId,
    tableId,
    status: { $in: ACTIVE_BOOKING_STATUSES },
    endAt: { $gt: new Date() },
  });

  if (hasActiveFutureBooking) {
    throw new AppError(
      'Cannot delete a table with active upcoming reservations. Disable the table instead.',
      409,
      'TABLE_HAS_ACTIVE_BOOKINGS'
    );
  }

  await table.deleteOne();
  return { deletedId: tableId };
}
