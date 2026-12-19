import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { roomIdParams } from '../validation/common.js';
import { listReadingsQuery, recordReadingBody, utilityStatusQuery } from '../validation/utilities.js';
import { getReadings, getLatestReading, postReading, getUtilityStatus } from '../controllers/utility.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listReadingsQuery }), h(getReadings));
// Phải khai báo trước các đường dẫn có tham số để "status" không bị coi là mã
router.get('/status', landlordOnly, validate({ query: utilityStatusQuery }), h(getUtilityStatus));
router.get('/latest/:roomId', validate({ params: roomIdParams }), h(getLatestReading));
router.post('/record', landlordOnly, validate({ body: recordReadingBody }), h(postReading));

export default router;
