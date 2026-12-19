import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import { listExpensesQuery, createExpenseBody, updateExpenseBody } from '../validation/misc.js';
import { getExpenses, createExpense, updateExpense, deleteExpense } from '../controllers/expense.controller.js';

const router = Router();
router.use(authenticateToken, landlordOnly);

router.get('/', validate({ query: listExpensesQuery }), h(getExpenses));
router.post('/', validate({ body: createExpenseBody }), h(createExpense));
router.put('/:id', validate({ params: idParams, body: updateExpenseBody }), h(updateExpense));
router.delete('/:id', validate({ params: idParams }), h(deleteExpense));

export default router;
