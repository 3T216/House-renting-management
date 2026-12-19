// Ảnh biên lai khách tải lên. Kiểm nội dung thật của tệp (không tin đuôi tệp hay Content-Type
// do người gửi khai), đặt tên ngẫu nhiên, lưu ngoài vùng phục vụ tĩnh và chỉ trả qua API có kiểm quyền.
import crypto from 'crypto';
import fs from 'fs/promises';
import path from 'path';
import { proofsDir } from '../config.js';
import { badRequest } from '../lib/errors.js';

const TYPES = {
  jpeg: { ext: 'jpg', mime: 'image/jpeg' },
  png: { ext: 'png', mime: 'image/png' },
  webp: { ext: 'webp', mime: 'image/webp' },
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// PNG hợp lệ: đúng chữ ký, khối đầu tiên là IHDR với chiều rộng, cao khác 0.
function inspectPng(buffer) {
  if (buffer.length < 33 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (buffer.toString('ascii', 12, 16) !== 'IHDR') return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

// JPEG hợp lệ: bắt đầu bằng FFD8FF và có khối SOF (khai báo kích thước) trước dữ liệu ảnh.
function inspectJpeg(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) return null;
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    const marker = buffer[offset + 1];
    if (marker === 0xff) {
      offset += 1; // byte đệm
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) return null; // hết ảnh hoặc bắt đầu dữ liệu mà chưa thấy SOF
    const length = buffer.readUInt16BE(offset + 2);
    const isStartOfFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isStartOfFrame) {
      if (offset + 9 > buffer.length) return null;
      const height = buffer.readUInt16BE(offset + 5);
      const width = buffer.readUInt16BE(offset + 7);
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (length < 2) return null;
    offset += 2 + length;
  }
  return null;
}

// WebP hợp lệ: RIFF....WEBP rồi một khối VP8, VP8L hoặc VP8X; kích thước RIFF khớp độ dài tệp.
function inspectWebp(buffer) {
  if (buffer.length < 20) return null;
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  if (buffer.readUInt32LE(4) + 8 > buffer.length) return null;
  return ['VP8 ', 'VP8L', 'VP8X'].includes(buffer.toString('ascii', 12, 16)) ? {} : null;
}

// Trả { type, ext, mime } nếu buffer đúng là ảnh JPG, PNG hoặc WEBP; ngược lại trả null.
export function inspectImage(buffer) {
  if (!Buffer.isBuffer(buffer)) return null;
  if (inspectPng(buffer)) return { type: 'png', ...TYPES.png };
  if (inspectJpeg(buffer)) return { type: 'jpeg', ...TYPES.jpeg };
  if (inspectWebp(buffer)) return { type: 'webp', ...TYPES.webp };
  return null;
}

const STORED_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

// Kiểm tra rồi ghi tệp. Ném 400 nếu không phải ảnh hợp lệ. Trả về tên tệp lưu trong cơ sở dữ liệu.
export async function saveProof(file) {
  const info = inspectImage(file.buffer);
  if (!info) throw badRequest('Tệp tải lên không phải ảnh hợp lệ. Chỉ nhận JPG, PNG hoặc WEBP.');
  const name = `${crypto.randomUUID()}.${info.ext}`;
  await fs.mkdir(proofsDir(), { recursive: true });
  await fs.writeFile(path.join(proofsDir(), name), file.buffer, { flag: 'wx' });
  return name;
}

export async function deleteProof(name) {
  if (!name || !STORED_NAME.test(name)) return;
  await fs.rm(path.join(proofsDir(), name), { force: true });
}

// Đường dẫn tuyệt đối của tệp đã lưu; từ chối tên lạ để không thoát khỏi thư mục lưu ảnh.
export function proofPath(name) {
  if (!name || !STORED_NAME.test(name)) return null;
  return path.join(proofsDir(), name);
}

export const proofMime = (name) => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');
