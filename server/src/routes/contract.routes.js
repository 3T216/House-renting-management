import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import {
  listContractsQuery, createContractBody, renewBody, terminateBody, settlementQuery, occupantsBody,
} from '../validation/contracts.js';
import {
  getContracts, getContractById, createContract, renewContract, getSettlement, terminateContract, replaceOccupants,
} from '../controllers/contract.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listContractsQuery }), h(getContracts));
router.get('/:id', validate({ params: idParams }), h(getContractById));
router.post('/', landlordOnly, validate({ body: createContractBody }), h(createContract));
router.put('/:id/renew', landlordOnly, validate({ params: idParams, body: renewBody }), h(renewContract));
router.get('/:id/settlement', landlordOnly, validate({ params: idParams, query: settlementQuery }), h(getSettlement));
router.put('/:id/terminate', landlordOnly, validate({ params: idParams, body: terminateBody }), h(terminateContract));
router.put('/:id/occupants', landlordOnly, validate({ params: idParams, body: occupantsBody }), h(replaceOccupants));

export default router;
