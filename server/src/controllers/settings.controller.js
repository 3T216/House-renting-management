import prisma from '../prisma.js';
import { SETTINGS_ID, getSettings } from '../services/settings.js';

// Mọi tài khoản đã đăng nhập đọc được (khách cần số tài khoản để chuyển tiền và đơn giá để đối chiếu hóa đơn).
export const getSettingsHandler = async (req, res) => res.json(await getSettings(prisma));

export const updateSettings = async (req, res) => {
  await getSettings(prisma); // đảm bảo dòng id = 1 đã có
  const data = Object.fromEntries(Object.entries(req.valid.body).filter(([, value]) => value !== undefined));
  const settings = await prisma.setting.update({ where: { id: SETTINGS_ID }, data });
  return res.json({ message: 'Đã lưu cài đặt. Hóa đơn đã lập không bị đổi.', settings });
};
