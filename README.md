# HỆ THỐNG QUẢN LÝ NHÀ TRỌ & CHI PHÍ THÔNG MINH (HOUSE RENTING MANAGEMENT)

Hệ thống quản lý phòng trọ, đồng hồ điện nước, tự động phát hành hóa đơn và tích hợp cổng thanh toán mã **VietQR** chuẩn Napas247.

Tài liệu chi tiết (cơ sở dữ liệu, API, nghiệp vụ, triển khai) nằm trong thư mục [`docs/`](docs): xem mục [Tài liệu](#-tài-liệu) ở cuối trang.

## 🖼️ Màn Hình Chính

| Tổng quan | Ghi điện nước cả khu |
| :---: | :---: |
| ![Tổng quan](docs/anh/tong-quan.png) | ![Ghi điện nước](docs/anh/dien-nuoc.png) |
| **Sơ đồ phòng** | **Hóa đơn** |
| ![Sơ đồ phòng](docs/anh/so-do-phong.png) | ![Hóa đơn](docs/anh/hoa-don.png) |

---

## 🚀 Hướng Dẫn Cài Đặt Và Chạy

Yêu cầu: **Node.js 20 trở lên** (nên dùng bản 22 LTS) và npm. Không cần cài hệ quản trị cơ sở dữ liệu, dự án dùng SQLite.

### 1. Cài đặt (làm một lần trên máy mới)

```bash
git clone https://github.com/3T216/House-renting-management.git
cd House-renting-management
npm run setup
```

`npm run setup` tự làm các việc sau: cài thư viện (thư mục gốc, `server`, `client`), tạo `server/.env` với khóa JWT ngẫu nhiên, tạo cơ sở dữ liệu bằng migration và nạp dữ liệu mẫu. Chạy lại lần hai vẫn an toàn: `.env` và dữ liệu đã có được giữ nguyên, dữ liệu mẫu chỉ nạp khi cơ sở dữ liệu còn trống.

### 2. Chạy ở chế độ phát triển

```bash
npm run dev
```

Lệnh này khởi chạy đồng thời hai dịch vụ:
- **Frontend (Client):** [http://localhost:5173](http://localhost:5173) (React + Vite)
- **Backend (Server):** [http://localhost:5000](http://localhost:5000) (Node.js + Express + Prisma SQLite)

### 3. Chạy như bản thật (production)

```bash
npm run build   # build giao diện vào client/dist
npm start       # một tiến trình, một cổng: http://localhost:5000
```

Ở chế độ này máy chủ Express phục vụ luôn giao diện đã build, nên không cần chạy Vite. Mặc định API chỉ nhận yêu cầu cùng nguồn; muốn cho giao diện ở địa chỉ khác gọi API thì đặt `CORS_ORIGIN` trong `server/.env` (danh sách cách nhau bằng dấu phẩy, hoặc `*`).

Khi chạy production, máy chủ tự áp các migration chưa áp lúc khởi động (`AUTO_MIGRATE`, mặc định bật ở production). Muốn có dữ liệu mẫu trên một máy mới tinh thì đặt `AUTO_SEED=true`: dữ liệu mẫu chỉ được nạp khi cơ sở dữ liệu còn trống.

### 4. Chạy bằng Docker

```bash
docker build -t nha-tro .
docker run -p 5000:5000 -v nha-tro-data:/var/data \
  -e JWT_SECRET=<chuoi-ngau-nhien-dai> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro
```

Cơ sở dữ liệu SQLite và ảnh biên lai nằm trong `/var/data`, nên phải gắn volume vào đó nếu muốn giữ dữ liệu. Repo có sẵn `render.yaml` để đưa lên [Render](https://render.com) bằng Blueprint. Hướng dẫn đầy đủ và các lưu ý: [`docs/trien-khai.md`](docs/trien-khai.md).

### 5. Chạy kiểm thử

```bash
npm test
```

Bộ test của máy chủ dùng cơ sở dữ liệu SQLite tạm riêng, không đụng tới `server/prisma/dev.db`. Mỗi lần đẩy mã lên `main` hoặc mở pull request, GitHub Actions chạy lại test máy chủ và build giao diện trên Node 20 và 22 (`.github/workflows/ci.yml`).

---

## 🔑 Tài Khoản Trải Nghiệm Mẫu (Demo Accounts)

Dữ liệu mẫu (nạp bởi `npm run setup` hoặc `npm run db:seed`) gồm 7 phòng (P101, P102, P201, P202, P203, P301, P302), trong đó 3 phòng đang có người thuê, 3 phòng trống và P203 đang bảo trì, kèm điện nước, hóa đơn và chi phí của 6 tháng gần nhất. Các tháng được tính theo **ngày chạy seed**, nên hóa đơn luôn "mới" dù bạn nạp vào lúc nào.

Trên giao diện Đăng nhập đã có sẵn nút **Đăng nhập nhanh 1-Click** (hiện khi `DEMO_MODE=true`) hoặc bạn có thể dùng thông tin sau:

| Vai trò | Email đăng nhập | Mật khẩu | Mô tả trải nghiệm |
| :--- | :--- | :--- | :--- |
| **Chủ trọ (Landlord)** | `admin@gmail.com` | `admin123` | Toàn quyền quản trị Dashboard, sơ đồ phòng, lập hợp đồng, nhập điện nước, phát hành hóa đơn & duyệt bill chuyển khoản. |
| **Khách thuê (P101)** | `hoang.nam@gmail.com` | `123456` | Người thuê phòng P101: xem thông tin phòng, xem hóa đơn tiền nhà (hóa đơn tháng này chưa trả), quét mã VietQR và gửi phản ánh hỏng hóc. |
| **Khách thuê (P201)** | `minh.anh@gmail.com` | `123456` | Người thuê phòng P201: hóa đơn tháng trước đang ở trạng thái *Chờ chủ trọ duyệt bill*; tháng này đã ghi điện nước, chưa lập hóa đơn. |
| **Khách thuê (P301)** | `tuan.kiet@gmail.com` | `123456` | Người thuê phòng P301: có hóa đơn *Quá hạn* từ hai tháng trước và hóa đơn tháng trước (chưa trả). |
| **Khách thuê (chưa có phòng)** | `thu.ha@gmail.com` | `123456` | Nguyễn Thu Hà, mới đăng ký, chưa thuê phòng nào: dùng để thử lập hợp đồng mới cho một phòng trống. |

> **Lưu ý:** các tài khoản mẫu có mật khẩu công khai. Khi đưa lên mạng để dùng thật, tắt `AUTO_SEED` và `DEMO_MODE`, hoặc đổi mật khẩu ngay.

> **Mẹo:** Khi đang ở bất kỳ trang nào, bạn có thể bấm nút **"Chuyển sang Khách thuê (P101)"** hoặc **"Chuyển sang Chủ trọ (Admin)"** trên thanh phía trên cùng (hiện khi `DEMO_MODE=true`) để chuyển qua lại tức thì giữa Chủ trọ và Khách thuê mà không cần đăng xuất!

---

## 🛠️ Công Nghệ & Kiến Trúc Sử Dụng

- **Frontend:**
  - React 18 + Vite (SPA), `react-router-dom`, `axios`
  - Vanilla CSS Modern Design System (Bảng màu Indigo/Slate, Glassmorphism, Micro-animations)
  - `lucide-react` Icons
  - `chart.js` + `react-chartjs-2` (Biểu đồ doanh thu & tỷ lệ lấp đầy phòng)
  - `canvas-confetti` (Hiệu ứng khi chuyển khoản thành công)
  - Tích hợp chuẩn **VietQR API** tự động sinh QR chuyển khoản ngân hàng có sẵn số tiền và mã phòng.

- **Backend:**
  - Node.js + Express.js (RESTful API)
  - **Prisma ORM** + **SQLite** (`server/prisma/dev.db` - Không cần cài đặt hệ quản trị CSDL cồng kềnh), cấu trúc bảng quản lý bằng **migration** (áp tự động lúc khởi động ở production)
  - **Zod** kiểm tra dữ liệu đầu vào, thông báo lỗi tiếng Việt
  - Bảo mật bằng **JSON Web Token (JWT)** & **Bcrypt.js**; ảnh biên lai (`multer`) lưu ngoài vùng tĩnh, chỉ đọc qua API có kiểm quyền
  - Phân quyền theo vai trò (RBAC): `LANDLORD` vs `TENANT`
  - **pdfkit** (hóa đơn PDF, phông DejaVu đủ dấu tiếng Việt) và **write-excel-file** (báo cáo năm dạng Excel)

- **Chất lượng & triển khai:**
  - Test tự động bằng `node:test` (hơn 190 test, mỗi tệp một cơ sở dữ liệu SQLite tạm)
  - **GitHub Actions**: chạy test và build trên Node 20 và 22
  - **Docker** (Dockerfile nhiều tầng) và **Render** (`render.yaml`, gói miễn phí cho bản demo, dữ liệu mẫu tự nạp lại)

---

## 📋 Các Lệnh Tiện Ích Database (Prisma)

```bash
# Làm mới: XÓA toàn bộ dữ liệu, tạo lại cấu trúc rồi nạp dữ liệu mẫu
npm run db:reset

# Nạp dữ liệu mẫu (bỏ qua nếu cơ sở dữ liệu đã có dữ liệu; thêm -- --force để xóa và nạp lại)
npm run db:seed

# Sau khi sửa server/prisma/schema.prisma: tạo migration mới
npm run db:migrate

# Xem dữ liệu trực quan bằng giao diện web Prisma Studio
npm run db:studio
```

Nếu `npm run setup` báo cơ sở dữ liệu cũ không có lịch sử migration (tạo từ bản trước bằng `db push`), chạy `npm run db:reset` để tạo lại.

---

## 📚 Tài Liệu

| Tài liệu | Nội dung |
| :--- | :--- |
| [`docs/kich-ban-demo.md`](docs/kich-ban-demo.md) | Kịch bản thuyết trình từng bước và các câu hỏi thường gặp |
| [`docs/nghiep-vu.md`](docs/nghiep-vu.md) | Ca sử dụng, vòng đời hợp đồng, phòng và hóa đơn (sơ đồ Mermaid), quy tắc điện nước, quyết toán khi trả phòng, những việc hệ thống chưa làm |
| [`docs/co-so-du-lieu.md`](docs/co-so-du-lieu.md) | Sơ đồ quan hệ các bảng, giải thích từng bảng và ràng buộc, lịch sử migration |
| [`docs/api.md`](docs/api.md) | Toàn bộ 58 API: đường dẫn, quyền, dữ liệu gửi lên, ví dụ phản hồi, mã lỗi |
| [`docs/trien-khai.md`](docs/trien-khai.md) | Biến môi trường, Docker, đưa lên Render, kiểm tra tự động, sao lưu, những gì đã và chưa kiểm chứng |
