import { apiClient } from './client.js';

export const adminApi = {
  getStats: () => apiClient.get('/admin/stats'),
  listUsers: (params) => apiClient.get('/admin/users', { params }),
  updateUserStatus: (id, isActive) => apiClient.patch(`/admin/users/${id}/status`, { isActive }),
  updateUserRole: (id, role) => apiClient.patch(`/admin/users/${id}/role`, { role }),
  listRestaurants: (params) => apiClient.get('/admin/restaurants', { params }),
  updateRestaurantStatus: (id, isActive) =>
    apiClient.patch(`/admin/restaurants/${id}/status`, { isActive }),
};
