// Quyền xem dữ liệu của khách thuê: chỉ phòng và hợp đồng của chính mình, và chỉ khi còn ở
// (hợp đồng ACTIVE hoặc EXPIRED). Hợp đồng đã thanh lý thì khách không còn xem phòng đó nữa.
import { LIVE_CONTRACT_STATUSES, ROLES } from '../lib/constants.js';
import { forbidden } from '../lib/errors.js';

export const isLandlord = (user) => user.role === ROLES.LANDLORD;

export const liveContractFilter = { status: { in: LIVE_CONTRACT_STATUSES } };

export async function tenantLiveContracts(client, userId) {
  return client.contract.findMany({
    where: { tenantId: userId, ...liveContractFilter },
    select: { id: true, roomId: true, startDate: true },
  });
}

export async function tenantRoomIds(client, userId) {
  return (await tenantLiveContracts(client, userId)).map((c) => c.roomId);
}

export async function assertTenantRoom(client, user, roomId) {
  const ids = await tenantRoomIds(client, user.id);
  if (!ids.includes(roomId)) throw forbidden('Bạn không có quyền truy cập phòng này.');
}

// Tên người dùng gọn cho phần "tenant" kèm theo phòng, hợp đồng, hóa đơn.
// Chủ trọ cần liên hệ khách nên thấy số điện thoại; CCCD chỉ trả ở chỗ thật sự cần.
export const TENANT_CONTACT = { id: true, fullName: true, phone: true, email: true, avatarUrl: true };
export const TENANT_WITH_ID_CARD = { ...TENANT_CONTACT, identityCard: true };
