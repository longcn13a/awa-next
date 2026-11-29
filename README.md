# AWA Next — backend mới

Dự án NestJS/TypeScript khởi tạo độc lập. Đã có bước đầu cho PostgreSQL và xác thực tương thích hệ cũ; phần lớn API nghiệp vụ và phân quyền chưa migrate, **không triển khai production**.

`awa-next` có repository Git riêng; các file dự án đã được theo dõi tại commit `aeef52c` khi kiểm tra ngày 2026-11-29.

## Bắt đầu / tiếp tục session

1. Đọc [AGENTS.md](AGENTS.md), [bảng tiến độ](docs/PROGRESS.md), [nhật ký](docs/SESSION_LOG.md), rồi các tài liệu được liên kết trong đó.
2. Giữ nguyên thay đổi sẵn có của dự án cũ. Không chạy migration hay ghi database production.
3. Chọn việc tiếp theo và cập nhật bằng chứng, rủi ro, bước tiếp sau mỗi session.

## Chạy cục bộ

Cài đặt tại máy hiện tại: Node/npm nằm trong `.tools/`; PostgreSQL 18 là cụm thử riêng trong `.tools/postgres-data`, chỉ nghe `127.0.0.1:55432`, database `awa_next_dev_test`. Thông tin kết nối nằm trong `.env.local` được Git bỏ qua, không chia sẻ hoặc commit file này. Database mới chưa có schema hay routine nghiệp vụ.

Trong PowerShell tại `awa-next`, nạp cấu hình vào session hiện tại bằng `. .\scripts\dev-env.ps1`; sau đó dùng `node`, `npm`. `scripts/db-smoke.cjs` chỉ cho phép cấu hình database thử riêng ở cổng 55432, không chạy với database tùy ý. Nếu execution policy chặn script, mở session bằng `powershell -NoProfile -ExecutionPolicy Bypass` rồi thực hiện lại. Nếu cụm DB thử ban đầu dừng, khởi động lại bằng:

```powershell
& 'D:\Program File\PostgreSQL\18\bin\pg_ctl.exe' -D .tools\postgres-data -l .tools\postgres.log -o '"-h 127.0.0.1 -p 55432"' -w start
```

Cần Node.js 24 hoặc 26 LTS và npm; phiên bản Node thực tế cùng dependency phải được kiểm chứng. Tại `awa-next/`:

```sh
npm install
npm run typecheck
npm test
npm run build
npm start
```

`GET http://127.0.0.1:3000/health/live` chỉ kiểm tra process HTTP sống, không chứng minh sẵn sàng phục vụ hay database hoạt động. Biến `PORT`, `HOST` lấy trực tiếp từ môi trường; `.env.example` là tài liệu mẫu, chưa có bộ tự nạp `.env`. Mặc định chỉ nghe localhost.

Các route `GET /auth/get-token`, `PUT /auth/check-token` và `PUT /user/login` yêu cầu `LEGACY_AUTH_SECRET` trong môi trường cùng bảng từ `sql/001_auth_sessions.sql` và `sql/002_password_hashes.sql`. Biến secret phải được cấp an toàn và tương thích cấu hình cũ nếu cần xác thực mật khẩu cũ; không đưa giá trị thật vào source. Các script chưa được chạy trên database cấu hình hiện tại; chỉ áp dụng sau khi xác định đúng môi trường và quyền. Login dùng `dbo.userinfo`. Không có secret, các route auth trả lỗi cấu hình và không phát token.

Sau khi đăng nhập thành công, mật khẩu cũ được nâng cấp dần sang Argon2id trong bảng riêng; lần sau AWA Next xác thực bằng hash. Nếu mật khẩu thay đổi ở hệ cũ, hash cũ không còn được dùng và được nâng cấp lại sau khi xác thực mật khẩu mới. Cột mật khẩu mã hóa cũ vẫn tồn tại để tương thích với `awa-be`, vì vậy việc thêm hash **chưa loại bỏ rủi ro của mật khẩu có thể giải mã trong database**. Cần kế hoạch ngừng backend cũ, chuyển các luồng đặt/đổi mật khẩu và xóa mật khẩu mã hóa sau cutover được phê duyệt. Chưa có rate limiting hoặc kiểm thử tải cho Argon2id.

## Tài liệu

- [Kế hoạch tổng thể](docs/MASTER_PLAN.md)
- [Danh mục nghiệp vụ và tiêu chí đối chiếu](docs/BUSINESS_INVENTORY.md)
- [Tiến độ và bước tiếp theo](docs/PROGRESS.md)
- [Nhật ký session](docs/SESSION_LOG.md)
- [Quy trình làm việc và nghiệm thu](docs/WORKFLOW.md)
- [Quy tắc coding và nguồn tham khảo](docs/CODING_RULES.md)
