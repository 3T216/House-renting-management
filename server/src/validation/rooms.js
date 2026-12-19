import { ROOM_MANUAL_STATUSES, ROOM_STATUSES } from '../lib/constants.js';
import { z, text, optionalText, number, positiveMoney, oneOf, id, opt, withDefault } from './common.js';

const roomFields = {
  roomCode: text('Mã phòng', { max: 20 }),
  floor: number('Tầng', { int: true, min: 0, max: 100 }),
  area: positiveMoney('Diện tích'),
  basePrice: positiveMoney('Giá cơ bản'),
  maxOccupants: number('Số người tối đa', { int: true, min: 1, max: 20 }),
  description: optionalText('Mô tả', { max: 1000 }),
  amenities: optionalText('Tiện nghi', { max: 500 }),
};

export const createRoomBody = z.object({
  ...roomFields,
  // RENTED chỉ do hợp đồng đặt nên không nằm trong danh sách được chọn
  status: withDefault(oneOf('Trạng thái', ROOM_MANUAL_STATUSES), 'VACANT'),
  maxOccupants: withDefault(roomFields.maxOccupants, 2),
});

export const updateRoomBody = z.object({
  roomCode: opt(roomFields.roomCode),
  floor: opt(roomFields.floor),
  area: opt(roomFields.area),
  basePrice: opt(roomFields.basePrice),
  maxOccupants: opt(roomFields.maxOccupants),
  description: roomFields.description,
  amenities: roomFields.amenities,
  // Nhận cả RENTED để khớp với dữ liệu giao diện gửi lại nguyên phòng; controller sẽ xử lý riêng
  status: opt(oneOf('Trạng thái', ROOM_STATUSES)),
});

export const listRoomsQuery = z.object({
  status: opt(oneOf('Trạng thái', ROOM_STATUSES)),
  floor: opt(number('Tầng', { int: true, min: 0, max: 100 })),
});

export { id };
