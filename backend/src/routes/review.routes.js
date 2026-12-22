import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as reviewController from '../controllers/review.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { createReviewSchema, restaurantReviewsQuerySchema } from '../validators/review.validator.js';

const router = Router({ mergeParams: true });

router.get('/', validate(restaurantReviewsQuerySchema), reviewController.list);
router.post(
  '/',
  authenticate,
  authorize(ROLES.CUSTOMER),
  validate(createReviewSchema),
  reviewController.create
);

export default router;
