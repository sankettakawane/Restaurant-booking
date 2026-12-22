import { apiClient } from './client.js';

export const restaurantApi = {
  listPublic: (params) => apiClient.get('/restaurants', { params }),
  getPublicDetail: (idOrSlug) => apiClient.get(`/restaurants/${idOrSlug}`),
  getAvailability: (restaurantId, params) =>
    apiClient.get(`/restaurants/${restaurantId}/availability`, { params }),
  listReviews: (restaurantId, params) =>
    apiClient.get(`/restaurants/${restaurantId}/reviews`, { params }),
  createReview: (restaurantId, payload) =>
    apiClient.post(`/restaurants/${restaurantId}/reviews`, payload),

  // Owner endpoints
  listMine: (params) => apiClient.get('/restaurants/owner/mine', { params }),
  getOwnerDetail: (id) => apiClient.get(`/restaurants/owner/${id}`),
  create: (payload) => apiClient.post('/restaurants', payload),
  update: (id, payload) => apiClient.patch(`/restaurants/${id}`, payload),
  toggleStatus: (id, isActive) => apiClient.patch(`/restaurants/${id}/status`, { isActive }),
  uploadImages: (id, formData) =>
    apiClient.post(`/restaurants/${id}/images`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  uploadMenuImages: (id, formData, category = 'Menu') =>
    apiClient.post(`/restaurants/${id}/menu-images`, formData, {
      params: { category },
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  removeImage: (id, imagePath) =>
    apiClient.delete(`/restaurants/${id}/images`, { data: { imagePath } }),
  removeMenuImage: (id, imagePath) =>
    apiClient.delete(`/restaurants/${id}/menu-images`, { data: { imagePath } }),
};
