# Triển khai

Tài liệu này nói cách đưa hệ thống lên chạy thật: tự chạy trên máy, đóng gói bằng Docker, và đưa lên mạng bằng Render. Cuối tài liệu có bảng ghi rõ **điều gì đã kiểm chứng, điều gì chưa**.

## 1. Bức tranh chung

Khi chạy thật chỉ có **một tiến trình Node, một cổng**. Express vừa trả API (`/api/...`) vừa phục vụ giao diện đã build (`client/dist`), nên không cần Nginx hay Vite.

```mermaid
flowchart LR
    TR["Trình duyệt"] -->|"HTTPS"| RD["Render<br/>(HTTPS, chuyển tiếp)"]
    RD -->|"HTTP, cổng PORT"| EX["Express (Node 22)<br/>API và giao diện"]
    EX --> DB[("SQLite<br/>/var/data/house.db")]
    EX --> UP[("Ảnh biên lai<br/>/var/data/uploads/proofs")]
    subgraph DISK["Thư mục /var/data<br/>(bền vững khi có gắn ổ đĩa)"]
        DB
        UP
    end
```

Hai thứ cần giữ lâu dài đều nằm trong thư mục `/var/data`: tệp cơ sở dữ liệu SQLite và ảnh biên lai. Mất thư mục này là mất hết dữ liệu, nên phải gắn ổ đĩa hoặc volume vào đó.

Lúc khởi động (`server/src/server.js`), máy chủ làm theo thứ tự:

1. Kiểm `JWT_SECRET`: thiếu hoặc còn giá trị mẫu thì báo lỗi và dừng.
2. Áp các migration chưa áp (`prisma migrate deploy`), nếu `AUTO_MIGRATE` bật. Mặc định bật khi `NODE_ENV=production`.
3. Nạp dữ liệu mẫu, nếu `AUTO_SEED=true` **và** cơ sở dữ liệu còn trống. Đã có dữ liệu thì bỏ qua.
4. Mở cổng `PORT`.

Bước 2 hoặc 3 lỗi thì máy chủ in "Không khởi động được máy chủ" và thoát với mã 1, không mở cổng nửa vời.

## 2. Biến môi trường

Máy chủ đọc biến môi trường (khi chạy trên máy thì đọc thêm từ `server/.env`). Mẫu đầy đủ nằm ở `server/.env.example`.

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `NODE_ENV` | `development` | `production` thì Express phục vụ giao diện, CORS chỉ cho cùng nguồn, tự áp migration |
| `PORT` | `5000` | Cổng lắng nghe. Render tự đặt biến này, không cần khai |
| `DATABASE_URL` | `file:./dev.db` (trong `.env.example`) | Đường dẫn tệp SQLite. Trong Docker: `file:/var/data/house.db` |
| `UPLOADS_DIR` | `server/uploads` | Thư mục lưu ảnh biên lai (nằm ngoài vùng phục vụ tĩnh, chỉ đọc qua API có kiểm quyền). Trong Docker: `/var/data/uploads` |
| `JWT_SECRET` | không có | Khóa ký phiên đăng nhập. **Bắt buộc**. Dùng chuỗi ngẫu nhiên dài. Đổi khóa là mọi người bị đăng xuất |
| `AUTO_MIGRATE` | bật ở production, tắt ở dev | Tự áp migration lúc khởi động |
| `AUTO_SEED` | tắt | Nạp dữ liệu mẫu khi cơ sở dữ liệu trống (cho bản demo) |
| `DEMO_MODE` | tắt | `true` thì giao diện hiện nút đăng nhập nhanh và chuyển vai trò mẫu |
| `CORS_ORIGIN` | trống | Các nguồn được gọi API từ trình duyệt, cách nhau bằng dấu phẩy, hoặc `*`. Trống: dev cho `localhost:5173`, production chỉ cùng nguồn |
| `CLIENT_DIST_DIR` | `client/dist` | Nơi Express tìm giao diện đã build |

Giá trị ban đầu của trang Cài đặt, **chỉ dùng lần đầu** (sau đó chủ trọ sửa ngay trong ứng dụng, đổi biến cũng không ảnh hưởng nữa):

| Biến | Mặc định |
|---|---|
| `ELECTRICITY_RATE` | 3500 (đồng/kWh) |
| `WATER_RATE` | 25000 (đồng/m³) |
| `INTERNET_RATE` | 100000 (đồng/tháng) |
| `TRASH_RATE` | 30000 (đồng/tháng) |
| `BANK_ID`, `BANK_NAME` | `MB`, `MB Bank` |
| `BANK_ACCOUNT_NO`, `BANK_ACCOUNT_NAME` | tài khoản mẫu, nhớ đổi sang tài khoản thật |

Tạo một `JWT_SECRET` ngẫu nhiên:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 3. Cách 1: tự chạy trên một máy (không Docker)

```bash
npm run setup   # cài thư viện, tạo server/.env có JWT_SECRET ngẫu nhiên, tạo CSDL, nạp dữ liệu mẫu
npm run build   # build giao diện vào client/dist
npm start       # NODE_ENV=production, một cổng: http://localhost:5000
```

`npm start` (`scripts/start.js`) đòi có `server/.env`; chưa build giao diện thì cảnh báo và chỉ phục vụ API.

## 4. Cách 2: Docker

`Dockerfile` ở gốc kho chia **ba tầng** để ảnh cuối nhỏ và sạch:

```mermaid
flowchart LR
    A["Tầng 1: client-build<br/>npm ci, npm run build<br/>(Vite, React nằm lại đây)"] -->|"chỉ chép client/dist"| C
    B["Tầng 2: server-deps<br/>npm ci --omit=dev<br/>npx prisma generate"] -->|"chỉ chép node_modules"| C
    C["Tầng 3: runtime<br/>node:22-bookworm-slim<br/>chạy node src/server.js"]
```

- **Tầng 1** dựng giao diện. Công cụ build không vào ảnh cuối.
- **Tầng 2** cài thư viện máy chủ **không gồm công cụ test** và sinh Prisma Client. Cần `openssl` vì bộ máy truy vấn của Prisma nạp nó trên Debian bản gọn.
- **Tầng 3** chỉ chép `server/{node_modules,package.json,prisma,src}` và `client/dist`. Có `HEALTHCHECK` gọi `/api/health` mỗi 30 giây.

`prisma` (công cụ dòng lệnh) nằm trong `dependencies` chứ không phải `devDependencies`, vì máy chủ gọi nó lúc khởi động để áp migration. Bỏ `--omit=dev` ở tầng 2 cũng được nhưng ảnh sẽ to hơn.

Dựng và chạy:

```bash
docker build -t nha-tro .
docker run -p 5000:5000 -v nha-tro-data:/var/data \
  -e JWT_SECRET=<chuoi-ngau-nhien-dai> -e AUTO_SEED=true -e DEMO_MODE=true nha-tro
```

Mở `http://localhost:5000`. Bản dùng thật thì bỏ `AUTO_SEED` và `DEMO_MODE`, rồi tạo tài khoản chủ trọ đầu tiên (xem mục 7).

Cờ `-v nha-tro-data:/var/data` là bắt buộc nếu muốn giữ dữ liệu: không gắn volume thì container bị xóa là mất tất cả.

Container chạy bằng người dùng `root`. Lý do: ổ đĩa bền vững của Render gắn vào với quyền của root, và một người dùng thường không ghi vào được. Nếu triển khai chỗ khác mà volume cho phép, nên thêm người dùng không đặc quyền.

## 5. Cách 3: đưa lên Render

`render.yaml` ở gốc kho là bản mô tả (Blueprint) để Render dựng mọi thứ chỉ bằng vài cú nhấp:

1. Đẩy mã lên GitHub.
2. Trên Render: **New, Blueprint**, chọn kho mã. Render đọc `render.yaml`.
3. Bấm triển khai. Render dựng ảnh từ `Dockerfile`, tự sinh `JWT_SECRET`, và kiểm `/api/health` trước khi chuyển lưu lượng sang bản mới.

Nội dung chính của blueprint:

| Mục | Giá trị | Vì sao |
|---|---|---|
| `runtime` | `docker` | Dùng đúng `Dockerfile` đã có |
| `plan` | `free` | Đủ cho bản demo, không mất tiền |
| `region` | `singapore` | Gần Việt Nam nhất |
| `healthCheckPath` | `/api/health` | Render biết bản mới đã sống |
| `JWT_SECRET` | `generateValue: true` | Render sinh chuỗi ngẫu nhiên lần đầu, giữ cố định về sau |
| `AUTO_SEED`, `DEMO_MODE` | `"true"` | Bản demo cho người xem: có dữ liệu sẵn và nút đăng nhập nhanh |

**Hạn chế cần biết:**

- **Gói free không có ổ đĩa.** SQLite và ảnh mất mỗi lần dịch vụ khởi động lại hoặc triển khai lại, rồi dữ liệu mẫu tự nạp lại. Chỉ dùng để xem thử.
- **Gói free tự ngủ** khi một lúc không có ai truy cập; lượt mở đầu tiên sau đó phải chờ khởi động lại. Trước giờ thuyết trình nên mở trang trước vài phút.
- **Muốn giữ dữ liệu** thì đổi `plan` sang gói trả phí (`starter` trở lên) và thêm vào cùng cấp với `plan`:

  ```yaml
      disk:
        name: nha-tro-data
        mountPath: /var/data
        sizeGB: 1
  ```

- **Có ổ đĩa thì chỉ chạy được một bản**, không tự nhân bản và triển khai lại sẽ ngắt vài giây. Với một khu trọ thì đủ; muốn nhiều bản phải đổi sang cơ sở dữ liệu máy chủ (PostgreSQL), việc này nằm ngoài phạm vi đồ án.
- **Bản demo công khai có tài khoản mẫu mật khẩu ai cũng biết** (`admin@gmail.com` / `admin123`, khách `123456`). Dùng thật thì đặt `AUTO_SEED` và `DEMO_MODE` thành `"false"`, hoặc đổi mật khẩu ngay sau lần chạy đầu.

## 6. Kiểm tra tự động (CI)

`.github/workflows/ci.yml` chạy mỗi lần đẩy mã lên `main`, mỗi pull request, và khi bấm chạy tay:

| Việc | Cách |
|---|---|
| Máy chủ | `npm ci`, rồi `npm test` trong `server` |
| Giao diện | `npm ci`, rồi `npm run build` trong `client` |
| Phiên bản | Ma trận Node **20** và **22** (README yêu cầu Node 20 trở lên), `ubuntu-latest` |

Đẩy mã mới lên cùng nhánh thì lượt chạy cũ đang dở bị hủy. Quyền của workflow chỉ là đọc mã (`contents: read`).

`npm test` không cần tệp `.env` và không đụng `server/prisma/dev.db`: mỗi tệp test chạy trong một tiến trình riêng với một cơ sở dữ liệu SQLite tạm tạo từ migration.

## 7. Vận hành

**Tạo tài khoản chủ trọ đầu tiên khi không dùng dữ liệu mẫu.** Không có API tự đăng ký chủ trọ (đăng ký công khai chỉ tạo khách thuê). Cách làm hiện tại là chạy tệp seed một lần ở môi trường mới (`AUTO_SEED=true` với cơ sở dữ liệu trống) rồi đổi mật khẩu tài khoản chủ trọ trong ứng dụng, hoặc chạy `server/prisma/seed.js` trong container. Việc này chưa có công cụ riêng, ghi ở đây để người triển khai không bất ngờ.

**Sao lưu.** Chép cả thư mục `/var/data` (tệp `house.db` và thư mục `uploads/proofs`). Chép khi máy chủ đang ít người dùng, hoặc dừng máy chủ rồi chép để chắc tệp SQLite không đang ghi dở. Muốn có bản sao tự động thì dùng tính năng chụp ảnh ổ đĩa của Render `[CHƯA ĐO]`: chưa thử trên tài khoản thật.

**Cập nhật phiên bản.** Đẩy mã mới: Render tự dựng lại (`autoDeploy: true`). Migration mới được áp tự động lúc khởi động, dữ liệu cũ giữ nguyên. Migration đã áp không được sửa lại; muốn đổi cấu trúc thì thêm migration mới (`npm run db:migrate` ở máy dev).

**Xem log.** Máy chủ ghi log ra đầu ra chuẩn (Render hiện ở tab Logs, Docker dùng `docker logs`). Lỗi 500 chỉ có chi tiết ở log, người dùng chỉ thấy câu chung.

**Múi giờ.** Ngày giờ nghiệp vụ tính theo giờ Việt Nam (UTC+7) trong mã, không phụ thuộc múi giờ của máy chủ, nên container chạy UTC vẫn đúng.

## 8. Đã kiểm chứng gì, chưa kiểm chứng gì

Mốc đo: 19/12/2026, máy Windows 11, Node 22.23.1 (và Node 20.20.2 cài tạm cho phép thử CI). Không dựng được Docker vì kho ảnh của Docker Desktop nằm ở ổ C, mà việc này được dặn không ghi ổ C.

| Hạng mục | Kết quả | Cách đo |
|---|---|---|
| Bộ test máy chủ | Đạt hết 196/196 | `npm test` trên Node 22, nhiều lần liền |
| Chạy test trên bản clone sạch, Node 20 và 22 | Đạt (190/190 lúc đó), build giao diện qua | Clone kho vào thư mục tạm, `npm ci`, `npm test`, `npm run build`: mô phỏng đúng các bước của CI |
| Migration không lệch với `schema.prisma` | Không có khác biệt | `prisma migrate diff` giữa cơ sở dữ liệu sau `migrate deploy` và schema |
| Chạy theo bước của Dockerfile | Đạt | `npm ci --omit=dev`, `prisma generate`, rồi chạy `NODE_ENV=production` với cơ sở dữ liệu mới: migration tự áp, dữ liệu mẫu tự nạp, giao diện và `/rooms` (đường dẫn của SPA) trả HTML, đăng nhập, PDF hóa đơn và Excel báo cáo trả 200 |
| Máy chủ khởi động thật | Đạt | `server/test/startup.test.js` chạy `node src/server.js` ở cổng thử, kiểm cả ca lỗi |
| `docker build` và chạy ảnh trong Linux | `[CHƯA ĐO]` | Chưa có Docker dùng được. Phần mô phỏng trên chỉ chứng minh các lệnh trong Dockerfile đúng, không chứng minh ảnh dựng được |
| Chạy trên Render thật (blueprint, health check) | `[CHƯA ĐO]` | Chưa có tài khoản để thử; `render.yaml` viết theo tài liệu của Render |
| GitHub Actions chạy thật | `[CHƯA ĐO]` | Chưa đẩy mã lên GitHub; chỉ mô phỏng các bước ở máy |
| Container chạy `root` ghi được vào ổ đĩa Render | `[CHƯA ĐO]` | Lập luận từ tài liệu, chưa thử |
