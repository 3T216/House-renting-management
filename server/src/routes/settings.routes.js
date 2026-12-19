import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { settingsBody } from '../validation/misc.js';
import { getSettingsHandler, updateSettings } from '../controllers/settings.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', h(getSettingsHandler));
router.put('/', landlordOnly, validate({ body: settingsBody }), h(updateSettings));

export default router;
