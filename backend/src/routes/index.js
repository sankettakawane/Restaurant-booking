import { Router } from 'express';
import { sendSuccess } from '../utils/apiResponse.js';
import adminRoutes from './admin.routes.js';
import authRoutes from './auth.routes.js';
import bookingRoutes from './booking.routes.js';
import notificationRoutes from './notification.routes.js';
import restaurantRoutes from './restaurant.routes.js';

const router = Router();

router.get('/health', (_req, res) => {
  return sendSuccess(res, {
    status: 'ok',
    service: 'tableease-api',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/restaurants', restaurantRoutes);
router.use('/bookings', bookingRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);

export default router;
