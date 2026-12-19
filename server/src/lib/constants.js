// Hằng số dùng chung. Trạng thái là chuỗi (SQLite của Prisma không có enum thật).
export const ROLES = { LANDLORD: 'LANDLORD', TENANT: 'TENANT' };

export const ROOM_STATUSES = ['VACANT', 'RENTED', 'MAINTENANCE', 'INACTIVE'];
// Trạng thái chủ trọ được đặt tay. RENTED chỉ do hợp đồng đặt.
export const ROOM_MANUAL_STATUSES = ['VACANT', 'MAINTENANCE', 'INACTIVE'];

// Hợp đồng quá hạn vẫn còn người ở cho tới khi gia hạn hoặc trả phòng,
// nên mọi chỗ hỏi "hợp đồng đang ở" phải dùng hằng số này chứ không viết riêng 'ACTIVE'.
export const LIVE_CONTRACT_STATUSES = ['ACTIVE', 'EXPIRED'];
export const CONTRACT_STATUSES = ['ACTIVE', 'EXPIRED', 'TERMINATED'];

export const INVOICE_STATUSES = ['UNPAID', 'PENDING_APPROVAL', 'PAID', 'OVERDUE', 'CANCELLED'];
// Hóa đơn còn nợ (chưa trả, đã quá hạn): có thể nộp bill, thu tiền mặt, sửa, hủy.
export const OPEN_INVOICE_STATUSES = ['UNPAID', 'OVERDUE'];
// Hóa đơn chưa thu được tiền, gồm cả đang chờ duyệt: tính vào công nợ.
export const OUTSTANDING_INVOICE_STATUSES = ['UNPAID', 'OVERDUE', 'PENDING_APPROVAL'];
export const PAYMENT_METHODS = ['CASH', 'BANK_TRANSFER', 'QR', 'DEPOSIT'];
// Cách khách tự khai khi nộp bill
export const TENANT_PAYMENT_METHODS = ['QR', 'BANK_TRANSFER'];

export const EXPENSE_CATEGORIES = ['REPAIR', 'UTILITY', 'SALARY', 'TAX', 'OTHER'];
export const FEEDBACK_CATEGORIES = ['REPAIR', 'NOISE', 'HYGIENE', 'BILLING', 'OTHER'];
export const FEEDBACK_STATUSES = ['PENDING', 'IN_PROGRESS', 'RESOLVED'];
export const NOTIFICATION_TYPES = ['BILL', 'ANNOUNCEMENT', 'ALERT'];

export const PASSWORD_MIN_LENGTH = 6;
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;
