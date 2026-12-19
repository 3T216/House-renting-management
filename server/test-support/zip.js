// Đọc các mục của một tệp .zip (xlsx là zip) bằng mã thuần, đủ để kiểm nội dung xuất ra.
// Chỉ hỗ trợ mục nén deflate hoặc không nén, đủ cho tệp do thư viện ghi Excel tạo.
import zlib from 'zlib';

export function readZipEntries(buffer) {
  const eocd = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw new Error('Không phải tệp zip: thiếu bản ghi kết thúc.');
  const total = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  const entries = {};
  for (let i = 0; i < total; i++) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) throw new Error('Danh mục zip hỏng.');
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + localNameLength + localExtraLength;
    const raw = buffer.subarray(start, start + compressedSize);
    entries[name] = method === 0 ? raw : zlib.inflateRawSync(raw);

    offset += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}
