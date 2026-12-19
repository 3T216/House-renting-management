// Ảnh nhỏ nhất vẫn hợp lệ cho từng loại, dựng bằng tay để test tải biên lai mà không cần tệp mẫu.
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
);

export const JPEG_1X1 = Buffer.from([
  0xff, 0xd8, // SOI
  0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, // APP0 JFIF
  0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x01, 0x00, 0x01, 0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, // SOF0 1x1
  0xff, 0xd9, // EOI
]);

export const WEBP_MIN = (() => {
  const chunk = Buffer.alloc(10);
  const header = Buffer.alloc(20);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + 8 + chunk.length, 4);
  header.write('WEBP', 8, 'ascii');
  header.write('VP8 ', 12, 'ascii');
  header.writeUInt32LE(chunk.length, 16);
  return Buffer.concat([header, chunk]);
})();

export const proofForm = (buffer, filename = 'bill.png', type = 'image/png', extra = {}) => {
  const form = new FormData();
  form.append('proof', new Blob([buffer], { type }), filename);
  for (const [key, value] of Object.entries(extra)) form.append(key, value);
  return form;
};
