import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { statsPeriodQuery, statsYearQuery } from '../validation/misc.js';
import { getDashboardStats, getRevenueStats, exportRevenue } from '../controllers/stats.controller.js';

const router = Router();
router.use(authenticateToken, landlordOnly);

router.get('/dashboard', validate({ query: statsPeriodQuery }), h(getDashboardStats));
router.get('/revenue', validate({ query: statsYearQuery }), h(getRevenueStats));
router.get('/export', validate({ query: statsYearQuery }), h(exportRevenue));

export default router;
