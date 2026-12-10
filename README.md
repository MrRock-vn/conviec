# SecureCloud Drive

Nền tảng Lưu trữ & Chia sẻ Tập tin Đám mây an toàn (Node.js + Express + MongoDB + React Vite + Nginx HTTPS + Docker Compose).

## Tính năng chính
- **Xác thực mạnh**: Đăng ký, đăng nhập, `bcrypt` (cost 12), JWT Access Token + Refresh Token Rotation (`httpOnly; SameSite=Strict`), xác thực 2 yếu tố **2FA TOTP** (QR Code).
- **Lưu trữ mã hóa**: Mã hóa phong bì **AES-256-GCM (Envelope Encryption)** trên từng tập tin (mỗi file có DEK & IV ngẫu nhiên, lưu dưới tên UUID ngẫu nhiên).
- **Quản lý tập tin**: Upload, Download, Xem trước ảnh/PDF/text, tạo thư mục, đổi tên, thùng rác (khôi phục / xóa vĩnh viễn), giới hạn dung lượng (Quota).
- **Chia sẻ linh hoạt**: Chia sẻ nội bộ theo quyền `Viewer` / `Editor` và tạo **Link công khai** có thời hạn, mật khẩu bảo vệ, giới hạn số lượt tải.
- **Bảo mật lớp ứng dụng**: Helmet (CSP, HSTS, nosniff), CORS, `express-rate-limit` chống brute-force, chặn NoSQL Injection (`$ne`), làm sạch XSS, kiểm tra Magic Bytes & chống Path Traversal.
- **Quản trị & Giám sát**: Trang Admin quản lý người dùng, dung lượng và xem **Audit Log** theo thời gian thực.

## Tài khoản Demo (tự động tạo khi khởi chạy)
| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Admin | `admin@securecloud.local` | `Admin@123456` |
| User A | `alice@securecloud.local` | `User@123456` |
| User B | `bob@securecloud.local` | `User@123456` |

## Cách chạy bằng Docker Compose (Khuyến nghị)
```bash
docker compose up --build -d
```
Truy cập ứng dụng tại: **https://localhost** (chấp nhận chứng chỉ tự ký trên trình duyệt).

## Chạy Script Kiểm thử Bảo mật (8 Test Cases - Bảng B4.2)
```bash
# Khi chạy qua Docker Nginx HTTPS:
$env:API_BASE="https://localhost/api"; node scripts/security-test.js

# Hoặc khi chạy backend dev ở cổng 5000:
node scripts/security-test.js
```
