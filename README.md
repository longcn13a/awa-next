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
npm run api
```

`npm run api` build ứng dụng và nạp `.env.local` bằng Node trước khi chạy; biến đã có trong môi trường được ưu tiên. Trên máy hiện tại, trước tiên nạp Node/npm vào PowerShell bằng `. .\scripts\dev-env.ps1` như hướng dẫn ở trên. Dừng ứng dụng bằng `Ctrl+C`. Cổng mặc định là 3000 và chỉ nghe localhost.

Khi khởi động, terminal in địa chỉ thực tế, ví dụ `API đang chạy tại http://127.0.0.1:3000`. Mỗi request hoàn tất được ghi dạng `GET /health/live 200 5.4 ms`; log chỉ chứa method, route, status và thời gian, không ghi query, header hoặc body. Để dùng cổng khác trong PowerShell, đặt `$env:PORT='3001'` trước `npm run api`.

`GET http://127.0.0.1:3000/health/live` chỉ kiểm tra process HTTP sống, không chứng minh sẵn sàng phục vụ hay database hoạt động. `.env.example` là tài liệu mẫu.

Các route `GET /auth/get-token`, `PUT /auth/check-token` và `PUT /user/login` yêu cầu `LEGACY_AUTH_SECRET` trong môi trường cùng hai bảng `dbo.awa_auth_sessions` và `dbo.awa_password_hashes` từ `sql/001_auth_sessions.sql` và `sql/002_password_hashes.sql`. Biến secret phải được cấp an toàn và tương thích cấu hình cũ nếu cần xác thực mật khẩu cũ; không đưa giá trị thật vào source. Các script không chạy tự động; chỉ áp dụng sau khi xác định đúng môi trường và quyền. Login dùng `dbo.userinfo`. Không có secret, các route auth trả lỗi cấu hình và không phát token.

`PUT /auth/logout` nhận token trong header và xóa phiên tương ứng, yêu cầu quyền DELETE trên `dbo.awa_auth_sessions`. `PUT /auth/check-token` chỉ cấp lại token khi token và phiên còn hạn, và không gia hạn phiên database. Các route được bảo vệ và refresh token đã đăng nhập kiểm tra thêm tài khoản vẫn hoạt động.

Sau khi đăng nhập thành công, mật khẩu cũ được nâng cấp dần sang Argon2id trong bảng riêng; lần sau AWA Next xác thực bằng hash. Nếu mật khẩu thay đổi ở hệ cũ, hash cũ không còn được dùng và được nâng cấp lại sau khi xác thực mật khẩu mới. Cột mật khẩu mã hóa cũ vẫn tồn tại để tương thích với `awa-be`, vì vậy việc thêm hash **chưa loại bỏ rủi ro của mật khẩu có thể giải mã trong database**. Cần kế hoạch ngừng backend cũ, chuyển các luồng đặt/đổi mật khẩu và xóa mật khẩu mã hóa sau cutover được phê duyệt. Chưa có rate limiting hoặc kiểm thử tải cho Argon2id.

## OpenSpec cho migration

OpenSpec quản lý proposal, yêu cầu, thiết kế và checklist theo từng lát cắt migration; đây không phải bằng chứng tự động về parity hay nghiệm thu nghiệp vụ. Quy tắc dự án nằm trong `openspec/config.yaml`; xem thêm `AGENTS.md`, `docs/WORKFLOW.md` và `docs/CODING_RULES.md`.

CLI 2.4.1 đã được cài cho Node cục bộ của máy này. Trên máy khác, cài CLI tương thích một lần bằng `npm install -g @fission-ai/openspec@2.4.1`, rồi tại repo dùng `openspec`. Nếu dùng Node đi kèm repo trên Windows, có thể gọi `.tools\node-v24.22.3-win-x64\openspec.cmd` trực tiếp; không cần nạp `.env.local` để chạy OpenSpec.

Trong chat GitHub Copilot:

1. `/openspec-explore` khảo sát luồng và các điểm chưa rõ, chưa sửa code.
2. `/openspec-propose <mô tả change>` tạo proposal/spec/design/tasks; review các artifact trước khi implementation.
3. `/openspec-apply-change <tên-change>` thực hiện checklist đã duyệt.
4. Chạy kiểm thử phù hợp và `openspec validate --all`; chỉ archive khi các task và kiểm chứng cần thiết hoàn tất.

Mỗi change tập trung vào một API hoặc nhóm API có quan hệ. Không tạo spec hồi tố cho toàn bộ backlog. Test mock/synthetic không được coi là đối soát nghiệp vụ; OpenSpec archive cũng không tự xác nhận production readiness.

## Tài liệu

- [Kế hoạch tổng thể](docs/MASTER_PLAN.md)
- [Danh mục nghiệp vụ và tiêu chí đối chiếu](docs/BUSINESS_INVENTORY.md)
- [Tiến độ và bước tiếp theo](docs/PROGRESS.md)
- [Nhật ký session](docs/SESSION_LOG.md)
- [Quy trình làm việc và nghiệm thu](docs/WORKFLOW.md)
- [Quy tắc coding và nguồn tham khảo](docs/CODING_RULES.md)
- [OpenSpec project configuration](openspec/config.yaml)
- [OpenAPI và Postman](docs/api/README.md)
