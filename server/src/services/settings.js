// Cài đặt chung của khu trọ: một dòng duy nhất (id = 1) trong bảng Setting.
// Lần đầu chưa có dòng nào thì lấy giá trị ban đầu từ biến môi trường (.env),
// từ đó về sau sửa trong trang Cài đặt chứ không đọc lại .env.
export const SETTINGS_ID = 1;

const numberOr = (value, fallback) => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
};

export function settingsFromEnv(env = process.env) {
  return {
    electricityRate: numberOr(env.ELECTRICITY_RATE, 3500),
    waterRate: numberOr(env.WATER_RATE, 25000),
    internetRate: numberOr(env.INTERNET_RATE, 100000),
    trashRate: numberOr(env.TRASH_RATE, 30000),
    bankId: env.BANK_ID || 'MB',
    bankName: env.BANK_NAME || 'MB Bank',
    bankAccountNo: env.BANK_ACCOUNT_NO || '0388889999',
    bankAccountName: env.BANK_ACCOUNT_NAME || 'NGUYEN VAN CHU TRO',
  };
}

// `client` là PrismaClient hoặc client giao dịch (tx), truyền vào để dùng chung kết nối của người gọi.
export async function getSettings(client) {
  const existing = await client.setting.findUnique({ where: { id: SETTINGS_ID } });
  if (existing) return existing;
  try {
    return await client.setting.create({ data: { id: SETTINGS_ID, ...settingsFromEnv() } });
  } catch (error) {
    // Hai yêu cầu cùng tạo dòng đầu tiên: người đến sau đọc lại dòng của người đến trước.
    if (error.code === 'P2002') return client.setting.findUnique({ where: { id: SETTINGS_ID } });
    throw error;
  }
}
