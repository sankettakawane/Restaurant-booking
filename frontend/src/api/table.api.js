import { apiClient } from './client.js';

export const tableApi = {
  listByRestaurant: (restaurantId) => apiClient.get(`/restaurants/${restaurantId}/tables`),
  create: (restaurantId, payload) => apiClient.post(`/restaurants/${restaurantId}/tables`, payload),
  update: (restaurantId, tableId, payload) =>
    apiClient.patch(`/restaurants/${restaurantId}/tables/${tableId}`, payload),
  toggleStatus: (restaurantId, tableId, isActive) =>
    apiClient.patch(`/restaurants/${restaurantId}/tables/${tableId}/status`, { isActive }),
  remove: (restaurantId, tableId) =>
    apiClient.delete(`/restaurants/${restaurantId}/tables/${tableId}`),
};
