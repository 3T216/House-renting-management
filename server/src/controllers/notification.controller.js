import prisma from '../prisma.js';
import { notFound } from '../lib/errors.js';

// Thông báo người này nhìn thấy: gửi riêng cho họ hoặc gửi chung cả khu, không tính thông báo do chính họ gửi.
const visibleTo = (userId) => ({
  OR: [{ receiverId: userId }, { receiverId: null }],
  NOT: { senderId: userId },
});

// Trạng thái đã đọc lưu riêng từng người (bảng NotificationRead), nên thông báo chung
// một người đọc rồi thì người khác vẫn thấy chưa đọc.
export const getNotifications = async (req, res) => {
  const { limit } = req.valid.query;
  const userId = req.user.id;
  const where = visibleTo(userId);

  const [rows, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      include: { reads: { where: { userId }, select: { id: true } } },
    }),
    prisma.notification.count({ where: { ...where, reads: { none: { userId } } } }),
  ]);

  const notifications = rows.map(({ reads, ...n }) => ({ ...n, isRead: reads.length > 0 }));
  return res.json({ unreadCount, notifications });
};

export const markAsRead = async (req, res) => {
  const { id } = req.valid.params;
  const userId = req.user.id;

  // Thông báo riêng của người khác coi như không tồn tại
  const visible = await prisma.notification.findFirst({ where: { id, ...visibleTo(userId) }, select: { id: true } });
  if (!visible) throw notFound('Không tìm thấy thông báo.');

  await prisma.notificationRead.upsert({
    where: { notificationId_userId: { notificationId: id, userId } },
    create: { notificationId: id, userId },
    update: {},
  });
  return res.json({ message: 'Đã đánh dấu đã đọc.' });
};

export const markAllAsRead = async (req, res) => {
  const userId = req.user.id;
  const unread = await prisma.notification.findMany({
    where: { ...visibleTo(userId), reads: { none: { userId } } },
    select: { id: true },
  });
  if (unread.length > 0) {
    await prisma.notificationRead.createMany({ data: unread.map((n) => ({ notificationId: n.id, userId })) });
  }
  return res.json({ message: 'Đã đánh dấu tất cả là đã đọc.', marked: unread.length });
};

export const createNotification = async (req, res) => {
  const { title, content, type, receiverId } = req.valid.body;

  if (receiverId !== undefined) {
    const receiver = await prisma.user.findUnique({ where: { id: receiverId }, select: { id: true } });
    if (!receiver) throw notFound('Không tìm thấy người nhận.');
  }

  const notification = await prisma.notification.create({
    data: { senderId: req.user.id, receiverId: receiverId ?? null, title, content, type, source: 'MANUAL' },
  });
  return res.status(201).json({ message: 'Gửi thông báo thành công!', notification });
};

// Thông báo chủ trọ tự soạn gần đây, kèm người nhận (receiver null là gửi cả khu).
// Thông báo hệ thống tự sinh (hóa đơn, hợp đồng, bill...) có source SYSTEM nên không lẫn vào đây.
export const getSentNotifications = async (req, res) => {
  const { limit } = req.valid.query;
  const notifications = await prisma.notification.findMany({
    where: { senderId: req.user.id, source: 'MANUAL' },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit,
    include: { receiver: { select: { id: true, fullName: true, email: true } } },
  });
  return res.json(notifications);
};
