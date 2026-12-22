import { Router } from 'express';
import { ROLES } from '../constants/roles.js';
import * as tableController from '../controllers/table.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { authorize } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createTableSchema,
  restaurantTablesParamSchema,
  tableItemParamSchema,
  toggleTableStatusSchema,
  updateTableSchema,
} from '../validators/table.validator.js';

const router = Router({ mergeParams: true });

router.use(authenticate, authorize(ROLES.OWNER, ROLES.SUPER_ADMIN));

router.get('/', validate(restaurantTablesParamSchema), tableController.list);
router.post('/', validate(createTableSchema), tableController.create);
router.patch('/:tableId', validate(updateTableSchema), tableController.update);
router.patch('/:tableId/status', validate(toggleTableStatusSchema), tableController.updateStatus);
router.delete('/:tableId', validate(tableItemParamSchema), tableController.remove);

export default router;
