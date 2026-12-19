# Kịch bản demo

Kịch bản đi hết một vòng của khu trọ, dùng khi thuyết trình.
Trước khi demo, chạy `npm run db:reset` để dữ liệu mẫu tính lại theo ngày hôm nay, rồi `npm run dev`.
Tắt máy chủ đang chạy trước khi `db:reset`: trên Windows lệnh dừng với lỗi `EBUSY` vì tệp dữ liệu đang mở (xem [`chay-local.md`](chay-local.md#13-sự-cố-thường-gặp)).
Demo trên bản Render thì làm theo [danh sách kiểm trước buổi bảo vệ](trien-khai.md#11-danh-sách-kiểm-trước-buổi-bảo-vệ).

## Chuẩn bị

- Mở hai cửa sổ trình duyệt, một cửa sổ ẩn danh: một bên là Chủ trọ, một bên là Khách thuê.
- Có sẵn một ảnh JPG hoặc PNG bất kỳ để làm ảnh biên lai.
- Cần có mạng để hiện mã VietQR.

## Phần 1. Khách mới vào ở

1. **Khách:** đăng nhập `thu.ha@gmail.com` / `123456`. Trang chủ báo chưa thuê phòng nào.
2. **Chủ trọ:** đăng nhập `admin@gmail.com` / `admin123`, mở **Tổng quan** để giới thiệu tỷ lệ lấp đầy, doanh thu, chi phí và lợi nhuận.
3. **Chủ trọ:** mở **Sơ đồ phòng**, chỉ ra phòng P102 đang trống.
4. **Chủ trọ:** vào **Hợp đồng thuê**, lập hợp đồng phòng P102 cho Nguyễn Thu Hà, thêm một người ở cùng.
5. **Khách:** tải lại trang, thấy phòng P102 và thông báo mới ở chuông.

## Phần 2. Thu tiền hằng tháng

1. **Chủ trọ:** vào **Ghi số điện nước**, nhập số mới cho phòng P301. Số cũ tự điền và bị khóa, nên không gõ nhầm được.
2. **Chủ trọ:** vào **Hóa đơn tiền phòng**, bấm **Lập hàng loạt cả khu**. Màn xem trước nói rõ phòng nào sẽ lập, phòng nào bỏ qua và vì sao.
3. **Khách:** đăng nhập `hoang.nam@gmail.com` / `123456`, mở hóa đơn, xem từng khoản, quét mã VietQR rồi gửi ảnh biên lai.
4. **Chủ trọ:** mở hóa đơn đó, xem ảnh, bấm từ chối với lý do "Ảnh mờ".
5. **Khách:** thấy lý do, gửi lại. **Chủ trọ:** duyệt.
6. **Chủ trọ:** tải hóa đơn PDF và báo cáo Excel.

## Phần 3. Khách trả phòng

1. **Chủ trọ:** vào **Hợp đồng thuê**, bấm **Trả phòng** với phòng P301 (phòng này đang nợ tiền).
2. Nhập thử phí hư hỏng: số hoàn lại hoặc còn thiếu đổi ngay.
3. Nếu cọc không đủ, nút xác nhận bị khóa cho tới khi tích đã thu phần còn thiếu.

## Câu hỏi thường gặp khi bảo vệ

| Câu hỏi | Ý trả lời |
| :--- | :--- |
| Hai người bấm lập hóa đơn cùng lúc thì sao? | Cơ sở dữ liệu có ràng buộc một hợp đồng một hóa đơn mỗi tháng, nên chỉ một lượt thành công. |
| Đổi giá điện thì hóa đơn cũ có đổi không? | Không. Hóa đơn lưu lại đơn giá lúc lập. |
| Khách có xem được hóa đơn của phòng khác không? | Không. Máy chủ kiểm quyền ở từng API, không chỉ ẩn nút trên giao diện. |
| Vì sao không xóa được phòng đã từng cho thuê? | Để giữ lịch sử hợp đồng và hóa đơn. Phòng đó chuyển sang "Ngừng sử dụng". |
| Khách cũ ra, khách mới vào cùng tháng thì điện nước tính thế nào? | Chỉ tính một lần, ở hóa đơn của khách cũ. Phần dùng sau lần ghi số sẽ vào tháng sau. |
| Hệ thống có tự biết tiền đã vào tài khoản không? | Chưa. Chủ trọ đối chiếu rồi duyệt tay. |
| Khách vào giữa tháng thì tính tiền phòng thế nào? | Theo số ngày ở trong tháng, tính cả ngày vào, làm tròn tới nghìn đồng. Internet và rác là khoản cố định, không chia theo ngày. Tháng cuối thì chủ trọ nhập số ngày ở khi lập hóa đơn. |

Quy tắc chi tiết nằm trong [`nghiep-vu.md`](nghiep-vu.md).
