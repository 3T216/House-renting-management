import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import { createNotificationBody, listNotificationsQuery } from '../validation/misc.js';
import { getNotifications, markAsRead, markAllAsRead, createNotification } from '../controllers/notification.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listNotificationsQuery }), h(getNotifications));
router.put('/read-all', h(markAllAsRead));
router.put('/:id/read', validate({ params: idParams }), h(markAsRead));
router.post('/', landlordOnly, validate({ body: createNotificationBody }), h(createNotification));

export default router;
