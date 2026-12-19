import multer from 'multer';
import { MAX_PROOF_BYTES } from '../lib/constants.js';

// Nhận một ảnh biên lai trong trường "proof", giữ trong bộ nhớ để kiểm nội dung thật
// (services/proofs.js) trước khi ghi xuống đĩa. Không tin đuôi tệp hay Content-Type do khách khai.
// Yêu cầu không phải multipart (vd. JSON) đi qua nguyên vẹn: ảnh là tùy chọn.
const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROOF_BYTES, files: 1, fields: 10, parts: 12 },
});

export const uploadProof = uploader.single('proof');
