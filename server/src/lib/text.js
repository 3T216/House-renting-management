// Bỏ dấu tiếng Việt và hạ chữ thường để tìm kiếm không phân biệt dấu ("anh" tìm ra "Ánh").
// SQLite chỉ so khớp không phân biệt hoa thường với chữ ASCII nên phải lọc trong mã.
export function foldText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}
