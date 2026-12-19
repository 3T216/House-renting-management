# HỆ THỐNG QUẢN LÝ NHÀ TRỌ & CHI PHÍ THÔNG MINH (HOUSE RENTING MANAGEMENT)

Hệ thống quản lý phòng trọ, đồng hồ điện nước, tự động phát hành hóa đơn và tích hợp cổng thanh toán mã **VietQR** chuẩn Napas247.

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

### 4. Chạy kiểm thử

```bash
npm test
```

Bộ test của máy chủ dùng cơ sở dữ liệu SQLite tạm riêng, không đụng tới `server/prisma/dev.db`.

---

## 🔑 Tài Khoản Trải Nghiệm Mẫu (Demo Accounts)

Trên giao diện Đăng nhập đã có sẵn nút **Đăng nhập nhanh 1-Click** hoặc bạn có thể dùng thông tin sau:

| Vai trò | Email đăng nhập | Mật khẩu | Mô tả trải nghiệm |
| :--- | :--- | :--- | :--- |
| **Chủ trọ (Landlord)** | `admin@gmail.com` | `admin123` | Toàn quyền quản trị Dashboard, sơ đồ phòng, lập hợp đồng, nhập điện nước, phát hành hóa đơn & duyệt bill chuyển khoản. |
| **Khách thuê (P101)** | `hoang.nam@gmail.com` | `123456` | Người thuê phòng P101: xem thông tin phòng, xem hóa đơn tiền nhà, quét mã VietQR và gửi phản ánh hỏng hóc. |
| **Khách thuê (P201)** | `minh.anh@gmail.com` | `123456` | Người thuê phòng P201: hóa đơn đang ở trạng thái *Chờ chủ trọ duyệt bill*. |
| **Khách thuê (P301)** | `tuan.kiet@gmail.com` | `123456` | Người thuê phòng P301: hóa đơn tháng 9 đang ở trạng thái *Quá hạn*. |

> **Mẹo:** Khi đang ở bất kỳ trang nào, bạn có thể bấm nút **"Chuyển vai trò Demo"** trên thanh Topbar phía trên cùng để chuyển qua lại tức thì giữa Chủ trọ và Khách thuê mà không cần đăng xuất!

---

## 🛠️ Công Nghệ & Kiến Trúc Sử Dụng

- **Frontend:**
  - React 18 + Vite (SPA)
  - Vanilla CSS Modern Design System (Bảng màu Indigo/Slate, Glassmorphism, Micro-animations)
  - `lucide-react` Icons
  - `chart.js` + `react-chartjs-2` (Biểu đồ doanh thu & tỷ lệ lấp đầy phòng)
  - `canvas-confetti` (Hiệu ứng khi chuyển khoản thành công)
  - Tích hợp chuẩn **VietQR API** tự động sinh QR chuyển khoản ngân hàng có sẵn số tiền và mã phòng.

- **Backend:**
  - Node.js + Express.js (RESTful API)
  - **Prisma ORM** + **SQLite** (`server/prisma/dev.db` - Không cần cài đặt hệ quản trị CSDL cồng kềnh)
  - Bảo mật bằng **JSON Web Token (JWT)** & **Bcrypt.js**
  - Phân quyền theo vai trò (RBAC): `LANDLORD` vs `TENANT`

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
