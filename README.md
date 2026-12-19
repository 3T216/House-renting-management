# HỆ THỐNG QUẢN LÝ NHÀ TRỌ & CHI PHÍ THÔNG MINH (HOUSE RENTING MANAGEMENT)

Hệ thống quản lý một khu nhà trọ: phòng, khách thuê, hợp đồng, điện nước, hóa đơn và chi phí.
Hóa đơn có mã **VietQR** sinh sẵn số tiền và nội dung chuyển khoản; khách nộp bill, chủ trọ đối chiếu rồi duyệt.
Một khu trọ, một chủ trọ; khách thuê tự đăng ký hoặc do chủ trọ tạo.

Tài liệu chi tiết (chạy trên máy, triển khai, cơ sở dữ liệu, API, nghiệp vụ) nằm trong thư mục [`docs/`](docs): xem mục [Tài liệu](#-tài-liệu) ở cuối trang.

## 🖼️ Màn Hình Chính

| Tổng quan | Ghi điện nước cả khu |
| :---: | :---: |
| ![Tổng quan](docs/anh/tong-quan.png) | ![Ghi điện nước](docs/anh/dien-nuoc.png) |
| **Sơ đồ phòng** | **Hóa đơn** |
| ![Sơ đồ phòng](docs/anh/so-do-phong.png) | ![Hóa đơn](docs/anh/hoa-don.png) |

---

## ✨ Tính Năng Chính

- **Phòng và khách thuê:** sơ đồ phòng (trống, đã thuê, bảo trì, ngừng sử dụng), hồ sơ khách, tạo tài khoản và đặt lại mật khẩu cho khách.
- **Hợp đồng:** lập hợp đồng, người ở cùng, gia hạn, trả phòng và quyết toán tiền cọc (trừ nợ và phí hư hỏng, hoàn lại hoặc thu thêm phần thiếu).
- **Điện nước:** ghi số cả khu một lượt, số cũ do máy chủ lấy từ kỳ trước, khóa sửa khi kỳ đó đã có hóa đơn.
- **Hóa đơn:** lập lẻ hoặc hàng loạt, tiền phòng tính theo số ngày ở khi không ở trọn tháng, chụp lại đơn giá lúc lập, tự chuyển quá hạn, xuất PDF có đủ dấu tiếng Việt.
- **Thanh toán:** khách quét mã VietQR rồi nộp bill kèm ảnh biên lai; chủ trọ duyệt, từ chối kèm lý do, hoặc thu tiền mặt.
- **Chi phí và báo cáo:** chi phí vận hành, Dashboard (doanh thu, chi phí, lợi nhuận, tỷ lệ lấp đầy, hợp đồng sắp hết hạn, phòng chưa ghi điện nước), xuất Excel theo năm.
- **Giao tiếp:** phản ánh hỏng hóc có trao đổi qua lại, thông báo cho cả khu hoặc riêng từng khách.
- **Cài đặt:** đơn giá điện, nước, internet, rác và tài khoản ngân hàng nhận tiền.

Quy tắc chi tiết của từng chức năng: [`docs/nghiep-vu.md`](docs/nghiep-vu.md).

---

## 🚀 Chạy Thử Nhanh

Yêu cầu: **Git** và **Node.js 20 trở lên** (nên dùng bản 22 LTS).
Không cần cài hệ quản trị cơ sở dữ liệu, dự án dùng SQLite.

```bash
git clone https://github.com/3T216/House-renting-management.git
cd House-renting-management
npm run setup
npm run dev
```

`npm run setup` cài thư viện, tạo `server/.env` với khóa JWT ngẫu nhiên, tạo cơ sở dữ liệu bằng migration và nạp dữ liệu mẫu.
Chạy lại lần hai vẫn an toàn: `.env` và dữ liệu đã có được giữ nguyên.

`npm run dev` mở giao diện ở <http://localhost:5173> và máy chủ ở <http://localhost:5000>.
Đăng nhập bằng một trong các tài khoản mẫu ở mục dưới.

**Hướng dẫn từng bước cho người mới** (cài Git và Node trên Windows, macOS, Linux, kết quả thật của từng lệnh, xem bằng điện thoại, cập nhật khi có mã mới, bảng sự cố thường gặp): [`docs/chay-local.md`](docs/chay-local.md).

Các cách chạy khác:

```bash
# Bản như thật: một tiến trình, một cổng (http://localhost:5000)
npm run build
npm start

# Docker (dữ liệu nằm trong volume nha-tro-data)
docker build -t nha-tro .
docker run -d --name nha-tro -p 5000:5000 -v nha-tro-data:/var/data -e JWT_SECRET=<chuoi-ngau-nhien-dai> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro

# Kiểm thử
npm test
```

Đưa lên mạng bằng Render (gói miễn phí cho bản demo, hoặc gói trả phí để giữ dữ liệu), chạy thật không dùng dữ liệu mẫu, sao lưu và danh sách kiểm trước buổi bảo vệ: [`docs/trien-khai.md`](docs/trien-khai.md).
Repo có sẵn `render.yaml` và `Dockerfile`.

---

## 🔑 Tài Khoản Trải Nghiệm Mẫu (Demo Accounts)

Dữ liệu mẫu (nạp bởi `npm run setup` hoặc `npm run db:seed`) gồm 7 phòng (P101, P102, P201, P202, P203, P301, P302), trong đó 3 phòng đang có người thuê, 3 phòng trống và P203 đang bảo trì, kèm điện nước, hóa đơn và chi phí của 6 tháng gần nhất.
Các tháng được tính theo **ngày chạy seed**, nên hóa đơn luôn "mới" dù bạn nạp vào lúc nào.

Trang Đăng nhập có sẵn hai nút **Đăng nhập nhanh tài khoản mẫu** (hiện khi `DEMO_MODE=true`), hoặc bạn có thể dùng thông tin sau:

| Vai trò | Email đăng nhập | Mật khẩu | Mô tả trải nghiệm |
| :--- | :--- | :--- | :--- |
| **Chủ trọ (Landlord)** | `admin@gmail.com` | `admin123` | Toàn quyền quản trị Dashboard, sơ đồ phòng, lập hợp đồng, nhập điện nước, phát hành hóa đơn & duyệt bill chuyển khoản. |
| **Khách thuê (P101)** | `hoang.nam@gmail.com` | `123456` | Người thuê phòng P101: xem thông tin phòng, xem hóa đơn tiền nhà (hóa đơn tháng này chưa trả), quét mã VietQR và gửi phản ánh hỏng hóc. |
| **Khách thuê (P201)** | `minh.anh@gmail.com` | `123456` | Người thuê phòng P201: hóa đơn tháng trước đang ở trạng thái *Chờ chủ trọ duyệt bill*; tháng này đã ghi điện nước, chưa lập hóa đơn. |
| **Khách thuê (P301)** | `tuan.kiet@gmail.com` | `123456` | Người thuê phòng P301: có hóa đơn *Quá hạn* từ hai tháng trước và hóa đơn tháng trước chưa trả (quá hạn khi hôm nay đã qua ngày 5). |
| **Khách thuê (chưa có phòng)** | `thu.ha@gmail.com` | `123456` | Nguyễn Thu Hà, mới đăng ký, chưa thuê phòng nào: dùng để thử lập hợp đồng mới cho một phòng trống. |

> **Lưu ý:** các tài khoản mẫu có mật khẩu công khai.
> Khi đưa lên mạng để dùng thật, tắt `AUTO_SEED` và `DEMO_MODE`, rồi tạo chủ trọ bằng `npm run create-landlord` (xem [`docs/trien-khai.md`](docs/trien-khai.md#7-chạy-thật-không-dùng-dữ-liệu-mẫu)).

> **Mẹo:** khi đang ở bất kỳ trang nào, bạn có thể bấm nút **"Chuyển sang Khách thuê (P101)"** hoặc **"Chuyển sang Chủ trọ (Admin)"** trên thanh phía trên cùng (hiện khi `DEMO_MODE=true`) để chuyển qua lại tức thì giữa Chủ trọ và Khách thuê mà không cần đăng xuất.

---

## 🛠️ Công Nghệ & Kiến Trúc Sử Dụng

- **Frontend:**
  - React 18 + Vite (SPA), `react-router-dom`, `axios`
  - Vanilla CSS Modern Design System (Bảng màu Indigo/Slate, Glassmorphism, Micro-animations)
  - `lucide-react` Icons
  - `chart.js` + `react-chartjs-2` (biểu đồ doanh thu, tỷ lệ lấp đầy, điện nước từng phòng)
  - `canvas-confetti` (hiệu ứng khi chuyển khoản thành công)
  - Mã QR chuyển khoản dựng bằng dịch vụ ảnh **VietQR** (`img.vietqr.io`), nên cần Internet để hiện mã.

- **Backend:**
  - Node.js + Express.js (RESTful API)
  - **Prisma ORM** + **SQLite** (`server/prisma/dev.db`, không cần cài hệ quản trị CSDL), cấu trúc bảng quản lý bằng **migration** (áp tự động lúc khởi động ở production)
  - **Zod** kiểm tra dữ liệu đầu vào, thông báo lỗi tiếng Việt
  - Bảo mật bằng **JSON Web Token (JWT)** & **Bcrypt.js**; ảnh biên lai (`multer`) lưu ngoài vùng tĩnh, chỉ đọc qua API có kiểm quyền
  - Phân quyền theo vai trò (RBAC): `LANDLORD` và `TENANT`
  - **pdfkit** (hóa đơn PDF, phông DejaVu đủ dấu tiếng Việt) và **write-excel-file** (báo cáo năm dạng Excel)

- **Chất lượng & triển khai:**
  - Test tự động bằng `node:test`: **205 test**, mỗi tệp một cơ sở dữ liệu SQLite tạm
  - **GitHub Actions**: chạy test và build trên Node 20 và 22, dựng và chạy thử ảnh Docker
  - **Docker** (Dockerfile nhiều tầng) và **Render** (`render.yaml`, gói miễn phí cho bản demo, dữ liệu mẫu tự nạp lại)

---

## 📋 Các Lệnh Hay Dùng

Chạy ở thư mục gốc.
Đầy đủ các lệnh ở [`docs/chay-local.md`](docs/chay-local.md#5-các-lệnh-npm).

| Lệnh | Việc |
| :--- | :--- |
| `npm run setup` | Cài thư viện, tạo `server/.env`, tạo cơ sở dữ liệu, nạp dữ liệu mẫu (chạy lại an toàn) |
| `npm run dev` | Chạy giao diện (5173) và máy chủ (5000) |
| `npm run build`, `npm start` | Build giao diện, chạy bản như thật một cổng |
| `npm test` | Chạy bộ test máy chủ |
| `npm run db:reset` | **XÓA toàn bộ dữ liệu**, tạo lại cấu trúc rồi nạp dữ liệu mẫu |
| `npm run db:studio` | Xem dữ liệu bằng giao diện web Prisma Studio |
| `npm run db:migrate` | Sau khi sửa `server/prisma/schema.prisma`: tạo migration mới |
| `npm run create-landlord -- --email <email> --name "<họ tên>"` | Tạo tài khoản chủ trọ đầu tiên khi chạy thật không dùng dữ liệu mẫu. Thêm `--reset-password` thì đặt lại mật khẩu chủ trọ |

Nạp lại dữ liệu mẫu bằng tay (xóa hết, nạp lại), chạy từ thư mục gốc:

```bash
npm --prefix server run db:seed -- --force
```

`npm run db:seed -- --force` từ thư mục gốc **không** chuyển được `--force`, nên không xóa gì và máy chủ bỏ qua bước nạp.

Nếu `npm run setup` báo cơ sở dữ liệu cũ không có lịch sử migration (tạo từ bản trước bằng `db push`), chạy `npm run db:reset` để tạo lại.
Trên Windows, tắt máy chủ đang chạy trước khi chạy `setup` hoặc `db:reset`.

---

## 📚 Tài Liệu

| Tài liệu | Nội dung |
| :--- | :--- |
| [`docs/chay-local.md`](docs/chay-local.md) | Hướng dẫn từng bước chạy trên máy cá nhân: cài Git và Node, `npm run setup`, đăng nhập, cấu trúc mã, các lệnh npm, `server/.env`, xem trên điện thoại, cập nhật, Prisma Studio, test, Docker, bảng sự cố |
| [`docs/trien-khai.md`](docs/trien-khai.md) | Biến môi trường, Docker, đưa lên Render gói miễn phí từng bước, đổi sang gói trả phí, chạy thật không dùng dữ liệu mẫu, sao lưu và phục hồi, danh sách kiểm trước buổi bảo vệ, những gì đã và chưa kiểm chứng |
| [`docs/kich-ban-demo.md`](docs/kich-ban-demo.md) | Kịch bản thuyết trình từng bước và các câu hỏi thường gặp |
| [`docs/nghiep-vu.md`](docs/nghiep-vu.md) | Ca sử dụng, vòng đời hợp đồng, phòng và hóa đơn (sơ đồ Mermaid), quy tắc điện nước, quyết toán khi trả phòng, những việc hệ thống chưa làm |
| [`docs/co-so-du-lieu.md`](docs/co-so-du-lieu.md) | Sơ đồ quan hệ các bảng, giải thích từng bảng và ràng buộc, lịch sử migration |
| [`docs/api.md`](docs/api.md) | Toàn bộ 58 API: đường dẫn, quyền, dữ liệu gửi lên, ví dụ phản hồi, mã lỗi |
