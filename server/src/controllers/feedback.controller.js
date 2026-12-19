import prisma from '../prisma.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { assertTenantRoom, isLandlord } from '../services/access.js';
import { notifyLandlords, notifyUser } from '../services/notify.js';

const replyAuthor = { select: { id: true, fullName: true, role: true } };

export const getFeedbacks = async (req, res) => {
  const { status, category, roomId } = req.valid.query;
  const where = {};
  if (status) where.status = status;
  if (category) where.category = category;
  if (roomId) where.roomId = roomId;
  if (!isLandlord(req.user)) where.userId = req.user.id;

  const feedbacks = await prisma.feedback.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      room: { select: { roomCode: true, floor: true } },
      user: { select: { fullName: true, phone: true, avatarUrl: true } },
      replies: { orderBy: { createdAt: 'asc' }, include: { user: replyAuthor } },
    },
  });
  return res.json(feedbacks);
};

export const createFeedback = async (req, res) => {
  const { roomId, title, content, category } = req.valid.body;

  const room = await prisma.room.findUnique({ where: { id: roomId } });
  if (!room) throw notFound('Không tìm thấy phòng tương ứng.');
  // Chỉ gửi được cho phòng mình đang thuê
  await assertTenantRoom(prisma, req.user, roomId);

  const feedback = await prisma.$transaction(async (tx) => {
    const created = await tx.feedback.create({
      data: { userId: req.user.id, roomId, title, content, category, status: 'PENDING' },
      include: { room: true, user: { select: { fullName: true } } },
    });
    await notifyLandlords(tx, {
      senderId: req.user.id,
      title: `Phản ánh mới từ phòng ${room.roomCode}`,
      content: `${req.user.fullName} (${room.roomCode}) đã gửi phản ánh: "${title}".`,
    });
    return created;
  });

  return res.status(201).json({ message: 'Gửi phản ánh thành công! Chủ trọ sẽ sớm xem xét giải quyết.', feedback });
};

export const replyFeedback = async (req, res) => {
  const { id } = req.valid.params;
  const { landlordReply, status } = req.valid.body;
  if (!landlordReply && !status) throw badRequest('Vui lòng nhập nội dung phản hồi hoặc chọn trạng thái xử lý.');

  const feedback = await prisma.feedback.findUnique({ where: { id }, include: { room: true } });
  if (!feedback) throw notFound('Không tìm thấy phản ánh này.');

  const resolved = status === 'RESOLVED';
  const updated = await prisma.$transaction(async (tx) => {
    const fb = await tx.feedback.update({
      where: { id },
      data: {
        ...(landlordReply && { landlordReply }),
        ...(status && { status }),
        ...(resolved && { resolvedAt: new Date() }),
      },
    });
    if (landlordReply) {
      await tx.feedbackReply.create({ data: { feedbackId: id, userId: req.user.id, content: landlordReply } });
    }
    await notifyUser(tx, {
      senderId: req.user.id,
      receiverId: feedback.userId,
      title: resolved ? 'Phản ánh đã được giải quyết' : 'Chủ trọ đã phản hồi yêu cầu',
      content: `Chủ trọ đã phản hồi về phản ánh "${feedback.title}": ${landlordReply || 'Đang tiến hành xử lý.'}`,
    });
    return fb;
  });

  return res.json({ message: 'Phản hồi khiếu nại thành công!', feedback: updated });
};

export const addFeedbackMessage = async (req, res) => {
  const { id } = req.valid.params;
  const { content } = req.valid.body;

  const feedback = await prisma.feedback.findUnique({ where: { id }, include: { room: true } });
  if (!feedback) throw notFound('Không tìm thấy phản ánh này.');
  if (!isLandlord(req.user) && feedback.userId !== req.user.id) {
    throw forbidden('Bạn không có quyền phản hồi yêu cầu này.');
  }

  const reply = await prisma.$transaction(async (tx) => {
    const created = await tx.feedbackReply.create({
      data: { feedbackId: id, userId: req.user.id, content },
      include: { user: replyAuthor },
    });
    if (isLandlord(req.user)) {
      await tx.feedback.update({ where: { id }, data: { landlordReply: content } });
      await notifyUser(tx, {
        senderId: req.user.id,
        receiverId: feedback.userId,
        title: 'Chủ trọ đã phản hồi yêu cầu',
        content: `Phản hồi mới cho "${feedback.title}": ${content}`,
      });
    } else {
      await notifyLandlords(tx, {
        senderId: req.user.id,
        title: `Phản hồi mới từ phòng ${feedback.room.roomCode}`,
        content: `${req.user.fullName} đã trả lời trong "${feedback.title}": ${content}`,
      });
    }
    return created;
  });

  return res.status(201).json({ message: 'Đã gửi phản hồi!', reply });
};
