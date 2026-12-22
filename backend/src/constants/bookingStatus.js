export const BOOKING_STATUS = Object.freeze({
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
  NO_SHOW: 'NO_SHOW',
});

export const ALL_BOOKING_STATUSES = Object.freeze(Object.values(BOOKING_STATUS));

export const ACTIVE_BOOKING_STATUSES = Object.freeze([
  BOOKING_STATUS.PENDING,
  BOOKING_STATUS.CONFIRMED,
]);

export const TABLE_TYPES = Object.freeze({
  INDOOR: 'INDOOR',
  OUTDOOR: 'OUTDOOR',
  WINDOW_SIDE: 'WINDOW_SIDE',
});

export const ALL_TABLE_TYPES = Object.freeze(Object.values(TABLE_TYPES));

export const PRICE_RANGES = Object.freeze(['$', '$$', '$$$', '$$$$']);
