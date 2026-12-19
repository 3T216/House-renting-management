import { Router } from 'express';
import { asyncHandler as h } from '../lib/async.js';
import { authenticateToken, landlordOnly } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParams } from '../validation/common.js';
import { listRoomsQuery, createRoomBody, updateRoomBody } from '../validation/rooms.js';
import { getRooms, getRoomById, createRoom, updateRoom, deleteRoom } from '../controllers/room.controller.js';

const router = Router();
router.use(authenticateToken);

router.get('/', validate({ query: listRoomsQuery }), h(getRooms));
router.get('/:id', validate({ params: idParams }), h(getRoomById));
router.post('/', landlordOnly, validate({ body: createRoomBody }), h(createRoom));
router.put('/:id', landlordOnly, validate({ params: idParams, body: updateRoomBody }), h(updateRoom));
router.delete('/:id', landlordOnly, validate({ params: idParams }), h(deleteRoom));

export default router;
