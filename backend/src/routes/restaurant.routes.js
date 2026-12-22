import { Router } from 'express';
import { uploadRestaurantImages } from '../config/upload.js';
import { ROLES } from '../constants/roles.js';
import * as restaurantController from '../controllers/restaurant.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createRestaurantSchema,
  listRestaurantsQuerySchema,
  menuImageUploadSchema,
  removeRestaurantImageSchema,
  restaurantIdParamSchema,
  toggleRestaurantStatusSchema,
  updateRestaurantSchema,
} from '../validators/restaurant.validator.js';
import { availabilityQuerySchema } from '../validators/booking.validator.js';
import tableRoutes from './table.routes.js';
import reviewRoutes from './review.routes.js';

const router = Router();

// Owner-specific listing & detail (must come before /:id)
router.get(
  '/owner/mine',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  restaurantController.listMine
);
router.get(
  '/owner/:id',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(restaurantIdParamSchema),
  restaurantController.getOwnerDetail
);

// Public discovery & real-time availability
router.get('/', validate(listRestaurantsQuerySchema), restaurantController.listPublic);
router.get('/:id/availability', validate(availabilityQuerySchema), restaurantController.getAvailability);
router.use('/:id/reviews', reviewRoutes);
router.get('/:id', restaurantController.getPublicDetail);

// Owner management
router.post(
  '/',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(createRestaurantSchema),
  restaurantController.create
);
router.patch(
  '/:id',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(updateRestaurantSchema),
  restaurantController.update
);
router.patch(
  '/:id/status',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(toggleRestaurantStatusSchema),
  restaurantController.updateStatus
);
router.post(
  '/:id/images',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(restaurantIdParamSchema),
  uploadRestaurantImages.array('images', 5),
  restaurantController.uploadImages
);
router.post(
  '/:id/menu-images',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(menuImageUploadSchema),
  uploadRestaurantImages.array('images', 5),
  restaurantController.uploadMenuImages
);
router.delete(
  '/:id/images',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(removeRestaurantImageSchema),
  restaurantController.removeImage
);
router.delete(
  '/:id/menu-images',
  authenticate,
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(removeRestaurantImageSchema),
  restaurantController.removeMenuImage
);

// Nested table management
router.use('/:restaurantId/tables', tableRoutes);

export default router;
