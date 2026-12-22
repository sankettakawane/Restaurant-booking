import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as bookingController from '../controllers/booking.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  bookingIdParamSchema,
  cancelBookingSchema,
  createBookingSchema,
  myBookingsQuerySchema,
  ownerBookingsQuerySchema,
  ownerCalendarQuerySchema,
  ownerCustomersQuerySchema,
  updateBookingStatusSchema,
} from '../validators/booking.validator.js';

const router = Router();

router.use(authenticate);

// Customer routes
router.post('/', authorize(ROLES.CUSTOMER), validate(createBookingSchema), bookingController.create);
router.get('/my', authorize(ROLES.CUSTOMER), validate(myBookingsQuerySchema), bookingController.listMine);

// Owner routes (must come before /:id)
router.get(
  '/restaurant/:restaurantId',
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(ownerBookingsQuerySchema),
  bookingController.listByRestaurant
);
router.get(
  '/restaurant/:restaurantId/calendar',
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(ownerCalendarQuerySchema),
  bookingController.getCalendar
);
router.get(
  '/restaurant/:restaurantId/customers',
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(ownerCustomersQuerySchema),
  bookingController.listRestaurantCustomers
);

// Single booking detail & actions
router.get('/:id', validate(bookingIdParamSchema), bookingController.getById);
router.patch(
  '/:id/cancel',
  authorize(ROLES.CUSTOMER),
  validate(cancelBookingSchema),
  bookingController.cancelByCustomer
);
router.patch(
  '/:id/status',
  authorize(ROLES.OWNER, ROLES.SUPER_ADMIN),
  validate(updateBookingStatusSchema),
  bookingController.updateStatus
);

export default router;
