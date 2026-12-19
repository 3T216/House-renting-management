// Nhãn loại chi phí, dùng ở trang Chi phí và Tổng quan.
export const EXPENSE_CATEGORIES = [
  { id: 'REPAIR', label: 'Sửa chữa' },
  { id: 'UTILITY', label: 'Điện nước, internet' },
  { id: 'SALARY', label: 'Lương, nhân công' },
  { id: 'TAX', label: 'Thuế, phí' },
  { id: 'OTHER', label: 'Khác' },
];

export const EXPENSE_LABELS = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c.id, c.label]));
