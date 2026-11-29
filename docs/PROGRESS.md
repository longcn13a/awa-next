# Bảng tiến độ AWA Next

Cập nhật: 2026-11-29 (Asia/Bangkok). Đây là nguồn trạng thái chính; chi tiết từng lần làm ở [SESSION_LOG.md](SESSION_LOG.md). Tỷ lệ theo số đầu việc không đại diện tỷ lệ chức năng hoàn thành. Không có lịch cam kết hoặc nhân sự được xác nhận.

| ID | Hạng mục | Trạng thái | Bằng chứng / phần còn thiếu |
|---|---|---|---|
| P00 | Xác lập mục tiêu, ranh giới, kế hoạch và bàn giao | Đang làm | Đã tạo bộ tài liệu; cần chủ sản phẩm xác nhận phạm vi và thứ tự nghiệp vụ. |
| P01 | Khởi tạo NestJS | Đang làm | Node 24.22.3/npm 11.19.1 cài cục bộ, có lockfile; typecheck, test, build, audit và HTTP liveness đạt. Chưa có auth hay API nghiệp vụ hoàn chỉnh. |
| P02 | Kiểm kê API, caller, schema và procedure | Đang làm | Đã lập [danh mục route/policy tĩnh và hồ sơ login](ROUTES_AND_LOGIN.md): 858 route tường minh, 261 mapping. Chưa xác minh route/policy runtime, caller ngoài workspace, schema/procedure hay contract DB. |
| P03 | Kiến trúc, hợp đồng API và quy tắc dữ liệu | Chưa làm | Có đề xuất ban đầu trong MASTER_PLAN; cần ADR, đối chiếu FE, decimal và cơ chế chuyển đổi. |
| P04 | Nền tảng bảo mật, cấu hình, logging và DB | Đang làm | Có pool PostgreSQL, cấu hình auth fail-closed, JWT tương thích và test cục bộ; chưa có quản lý secret, phân quyền chung, readiness hay review bảo mật. |
| P05 | Kiểm thử, CI, quan sát và môi trường | Đang làm | PostgreSQL 18.7 thử nghiệm riêng tại localhost; kiểm tra kết nối, bảng tạm và rollback đạt. Chưa có schema/routine nghiệp vụ, CI hay đối chiếu dữ liệu. |
| P06 | Pilot một luồng end-to-end | Đang làm | Đã bắt đầu logic đọc tỷ giá PostgreSQL trong `src/system/get-rates.ts`; test mock đạt. Chưa nối DB, auth, HTTP, chưa chạy integration hay đối chiếu dữ liệu. |
| P07 | Danh mục và hệ thống | Chưa làm | Chưa migrate API hoặc xác minh hành vi. |
| P08 | Người dùng và quyền | Đang làm | Login nâng cấp dần mật khẩu sang Argon2id trong bảng riêng, có test mock và PostgreSQL cục bộ; cột mã hóa cũ vẫn tồn tại. Script bảng phiên/hash chưa áp dụng trên database cấu hình; cần kế hoạch cutover, quyền và kiểm thử dữ liệu đại diện. |
| P09 | Chứng từ/kế toán/tài chính | Chưa làm | Chưa đối chiếu chức năng, procedure hoặc dữ liệu. |
| P10 | Mua/bán/công nợ/thuế | Chưa làm | Phân loại nghiệp vụ mới là giả thuyết, cần xác nhận. |
| P11 | Kho, giá vốn, tài sản, công cụ | Chưa làm | Cần dữ liệu chuẩn và quy tắc đồng thời. |
| P12 | Báo cáo, xuất file, batch | Chưa làm | Chưa chọn cơ chế job, chưa so sánh báo cáo cũ. |
| P13 | Hiệu năng, bảo mật, UAT, cutover | Chưa làm | Chưa có mục tiêu tải, môi trường hoặc kết quả nghiệm thu. |
| P14 | Vận hành sau chuyển đổi | Chưa làm | Chưa có runbook, SLO, backup/restore được kiểm chứng. |

## Ưu tiên session tiếp theo

1. Xác nhận môi trường đích và phương án schema phiên/hash, secret, chuyển phiên trước khi áp dụng `sql/001_auth_sessions.sql`, `sql/002_password_hashes.sql` hoặc mở auth cho client.
2. Tiếp tục nền tảng phân quyền, xác thực theo request và kiểm thử DB thực trên dữ liệu thử; đánh giá hiệu lực/thu hồi phiên và giới hạn tương thích cũ.
3. Hoàn thiện route tỷ giá và đối chiếu kết quả; không yêu cầu khảo sát caller thực tế.

## Chặn / quyết định mở

- `.env.local` đã được người dùng đổi sang PostgreSQL 17.11; chỉ kết nối và đọc metadata, không xác nhận đó là môi trường được phép ghi. Bảng `dbo.userinfo` có mặt, chưa có bảng phiên mới; script tạo bảng chưa chạy tại đó. PostgreSQL 18 cục bộ riêng dùng cho kiểm thử ghi.
- `LEGACY_AUTH_SECRET` đã được tạo ngẫu nhiên trong `.env.local` theo yêu cầu; chưa xác nhận trùng secret backend cũ, nên chưa thể dùng để giải mã mật khẩu cũ hoặc xác minh token cũ nếu hai giá trị khác nhau.
- npm báo cấu hình `python` không được nhận diện và script cài đặt esbuild/argon2 chưa được duyệt, dù native binding và test hiện đạt. `crypto-js` đã ngừng bảo trì và vẫn cần để đọc mật khẩu cũ; hash bổ sung không xóa bản mã có thể giải mã. Cần kế hoạch cutover, đặt lại/nâng cấp mật khẩu còn lại, rate limiting và benchmark Argon2id trước production.
- Chưa xác định phạm vi sản phẩm, frontend/client ngoài repo, chủ nghiệp vụ, deadline, ngân sách, tải mục tiêu, mô hình triển khai và identity provider.
- Migration PostgreSQL cũ dở dang; tài liệu cũ ghi tạm hoãn xử lý race condition/constraint/locking. Chưa xem đây là đạt chuẩn production.
- `v_dmtd`, `v_dmtd2`, `v_dmtd3` thiếu filter đơn vị theo ghi chú schema; cần xác nhận phạm vi dữ liệu và phân quyền.
- `awa-next` có repository Git riêng; giữ nguyên thay đổi đã staged và chưa staged của workspace.
