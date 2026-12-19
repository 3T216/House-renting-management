// Tạo thông báo trong cùng giao dịch với việc gây ra nó.
export function notifyUser(client, { senderId, receiverId, title, content, type = 'ANNOUNCEMENT' }) {
  return client.notification.create({ data: { senderId, receiverId, title, content, type } });
}

// Một khu trọ, một chủ trọ; vẫn gửi cho mọi tài khoản chủ trọ nếu có nhiều hơn.
export async function notifyLandlords(client, { senderId, title, content, type = 'ALERT' }) {
  const landlords = await client.user.findMany({ where: { role: 'LANDLORD' }, select: { id: true } });
  if (landlords.length === 0) return;
  await client.notification.createMany({
    data: landlords.map((l) => ({ senderId, receiverId: l.id, title, content, type })),
  });
}

export const formatMoney = (value) => `${Math.round(value).toLocaleString('vi-VN')} đ`;
