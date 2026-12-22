import { apiClient } from './client.js';

export const bookingApi = {
  create: (payload) => apiClient.post('/bookings', payload),
  listMine: (params) => apiClient.get('/bookings/my', { params }),
  getById: (id) => apiClient.get(`/bookings/${id}`),
  cancelByCustomer: (id, reason = '') => apiClient.patch(`/bookings/${id}/cancel`, { reason }),

  // Owner endpoints
  listByRestaurant: (restaurantId, params) =>
    apiClient.get(`/bookings/restaurant/${restaurantId}`, { params }),
  getCalendar: (restaurantId, month) =>
    apiClient.get(`/bookings/restaurant/${restaurantId}/calendar`, { params: { month } }),
  listRestaurantCustomers: (restaurantId, params) =>
    apiClient.get(`/bookings/restaurant/${restaurantId}/customers`, { params }),
  updateStatus: (id, payload) => apiClient.patch(`/bookings/${id}/status`, payload),
};
