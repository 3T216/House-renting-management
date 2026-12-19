import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import { listTenantsQuery, createTenantBody, updateTenantBody, resetPasswordBody } from '../validation/misc.js';
import { getTenants, getTenantById, createTenant, updateTenant, resetTenantPassword } from '../controllers/tenant.controller.js';

const router = Router();
router.use(authenticateToken, landlordOnly);

router.get('/', validate({ query: listTenantsQuery }), h(getTenants));
router.get('/:id', validate({ params: idParams }), h(getTenantById));
router.post('/', validate({ body: createTenantBody }), h(createTenant));
router.put('/:id/reset-password', validate({ params: idParams, body: resetPasswordBody }), h(resetTenantPassword));
router.put('/:id', validate({ params: idParams, body: updateTenantBody }), h(updateTenant));

export default router;
