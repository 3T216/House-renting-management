import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly, tenantOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import { listFeedbacksQuery, createFeedbackBody, replyFeedbackBody, feedbackMessageBody } from '../validation/misc.js';
import { getFeedbacks, createFeedback, replyFeedback, addFeedbackMessage } from '../controllers/feedback.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listFeedbacksQuery }), h(getFeedbacks));
router.post('/', tenantOnly, validate({ body: createFeedbackBody }), h(createFeedback));
router.put('/:id/reply', landlordOnly, validate({ params: idParams, body: replyFeedbackBody }), h(replyFeedback));
router.post('/:id/messages', validate({ params: idParams, body: feedbackMessageBody }), h(addFeedbackMessage));

export default router;
