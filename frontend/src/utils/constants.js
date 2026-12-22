export const ROLES = {
  CUSTOMER: 'CUSTOMER',
  OWNER: 'OWNER',
  SUPER_ADMIN: 'SUPER_ADMIN',
};

export const BOOKING_STATUS = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
  NO_SHOW: 'NO_SHOW',
};

export const TABLE_TYPES = {
  INDOOR: 'INDOOR',
  OUTDOOR: 'OUTDOOR',
  WINDOW_SIDE: 'WINDOW_SIDE',
};

export const TABLE_TYPE_LABELS = {
  INDOOR: 'Indoor',
  OUTDOOR: 'Outdoor',
  WINDOW_SIDE: 'Window Side',
};

export const PRICE_RANGES = ['$', '$$', '$$$', '$$$$'];

export const DAYS_OF_WEEK = [
  { value: 0, short: 'Sun', label: 'Sunday' },
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
];

export const POPULAR_CUISINES = [
  'Italian',
  'Japanese',
  'French',
  'Indian',
  'Mexican',
  'Mediterranean',
  'Steakhouse',
  'Seafood',
  'Modern American',
  'Thai',
];

export const COMMON_TIMEZONES = [
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Asia/Kolkata',
  'Asia/Tokyo',
  'Asia/Singapore',
  'Australia/Sydney',
  'UTC',
];
