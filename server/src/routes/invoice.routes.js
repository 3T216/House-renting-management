import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly, tenantOnly } from '../middlewares/auth.js';
import { uploadProof } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import {
  listInvoicesQuery, generateInvoiceBody, generateBulkBody, updateInvoiceBody, rejectPaymentBody, submitPaymentBody,
} from '../validation/invoices.js';
import {
  getInvoices, getInvoiceById, generateInvoice, generateBulk, submitPayment, verifyPayment, rejectPayment,
  collectCash, updateInvoice, cancelInvoice, getProof, getInvoicePdf,
} from '../controllers/invoice.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listInvoicesQuery }), h(getInvoices));
router.post('/generate', landlordOnly, validate({ body: generateInvoiceBody }), h(generateInvoice));
router.post('/generate-bulk', landlordOnly, validate({ body: generateBulkBody }), h(generateBulk));

router.get('/:id', validate({ params: idParams }), h(getInvoiceById));
router.get('/:id/proof', validate({ params: idParams }), h(getProof));
router.get('/:id/pdf', validate({ params: idParams }), h(getInvoicePdf));
// Kiểm quyền trước khi nhận tệp, để người không có quyền không bắt máy chủ đọc cả ảnh
router.post('/:id/submit-payment', tenantOnly, uploadProof, validate({ params: idParams, body: submitPaymentBody }), h(submitPayment));
router.put('/:id/verify-payment', landlordOnly, validate({ params: idParams }), h(verifyPayment));
router.put('/:id/reject-payment', landlordOnly, validate({ params: idParams, body: rejectPaymentBody }), h(rejectPayment));
router.put('/:id/collect-cash', landlordOnly, validate({ params: idParams }), h(collectCash));
router.put('/:id/cancel', landlordOnly, validate({ params: idParams }), h(cancelInvoice));
router.put('/:id', landlordOnly, validate({ params: idParams, body: updateInvoiceBody }), h(updateInvoice));

export default router;
