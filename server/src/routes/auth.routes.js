import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { registerBody, loginBody, updateProfileBody, changePasswordBody } from '../validation/auth.js';
import { register, login, getMe, updateProfile, changePassword } from '../controllers/auth.controller.js';

const router = Router();

router.post('/register', validate({ body: registerBody }), h(register));
router.post('/login', validate({ body: loginBody }), h(login));
router.get('/me', authenticateToken, h(getMe));
router.put('/profile', authenticateToken, validate({ body: updateProfileBody }), h(updateProfile));
router.put('/change-password', authenticateToken, validate({ body: changePasswordBody }), h(changePassword));

export default router;
