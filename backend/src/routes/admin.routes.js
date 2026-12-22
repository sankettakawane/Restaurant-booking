import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  listAdminRestaurantsQuerySchema,
  listAdminUsersQuerySchema,
  updateAdminRestaurantStatusSchema,
  updateAdminUserRoleSchema,
  updateAdminUserStatusSchema,
} from '../validators/admin.validator.js';

const router = Router();

router.use(authenticate, authorize(ROLES.SUPER_ADMIN));

router.get('/stats', adminController.getStats);

router.get('/users', validate(listAdminUsersQuerySchema), adminController.listUsers);
router.patch(
  '/users/:id/status',
  validate(updateAdminUserStatusSchema),
  adminController.updateUserStatus
);
router.patch(
  '/users/:id/role',
  validate(updateAdminUserRoleSchema),
  adminController.updateUserRole
);

router.get(
  '/restaurants',
  validate(listAdminRestaurantsQuerySchema),
  adminController.listRestaurants
);
router.patch(
  '/restaurants/:id/status',
  validate(updateAdminRestaurantStatusSchema),
  adminController.updateRestaurantStatus
);

export default router;
