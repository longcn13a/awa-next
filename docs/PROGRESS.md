# Bảng tiến độ AWA Next

Cập nhật: 2026-11-29 (Asia/Bangkok). Đây là nguồn trạng thái chính; chi tiết từng lần làm ở [SESSION_LOG.md](SESSION_LOG.md). Tỷ lệ theo số đầu việc không đại diện tỷ lệ chức năng hoàn thành. Không có lịch cam kết hoặc nhân sự được xác nhận.

| ID | Hạng mục | Trạng thái | Bằng chứng / phần còn thiếu |
|---|---|---|---|
| P00 | Xác lập mục tiêu, ranh giới, kế hoạch và bàn giao | Đang làm | Đã tạo bộ tài liệu; cần chủ sản phẩm xác nhận phạm vi và thứ tự nghiệp vụ. |
| P01 | Khởi tạo NestJS | Đang làm | Node 24.22.3/npm 11.19.1 cài cục bộ, có lockfile; `npm run api` build và nạp `.env.local`; typecheck, test, build, audit và HTTP liveness đạt. Chưa có auth hay API nghiệp vụ hoàn chỉnh. |
| P02 | Kiểm kê API, caller, schema và procedure | Đang làm | Đã lập [danh mục route/policy tĩnh và hồ sơ login](ROUTES_AND_LOGIN.md): 858 route tường minh, 261 mapping. Chưa xác minh route/policy runtime, caller ngoài workspace, schema/procedure hay contract DB. |
| P03 | Kiến trúc, hợp đồng API và quy tắc dữ liệu | Đang làm | Có [định hướng module và giảm lặp](ARCHITECTURE_MIGRATION.md), repository auth/tỷ giá/danh mục và OpenAPI tám route; còn cần decimal, cơ chế chuyển đổi và kiểm thử contract theo từng luồng. |
| P04 | Nền tảng bảo mật, cấu hình, logging và DB | Đang làm | Có pool, transaction và guard kiểm tra JWT/phiên còn hạn cho route được bảo vệ; chưa có logout, kiểm tra trạng thái user mỗi request, phân quyền đầy đủ, readiness hay review bảo mật. |
| P05 | Kiểm thử, CI, quan sát và môi trường | Đang làm | PostgreSQL 18.7 thử nghiệm riêng tại localhost; kiểm tra kết nối, bảng tạm và rollback đạt. Chưa có schema/routine nghiệp vụ, CI hay đối chiếu dữ liệu. |
| P06 | Pilot một luồng end-to-end | Đang làm | `PUT /system/get-rates` đã nối guard/HTTP/DB; test mock và PostgreSQL cục bộ với function giả đạt, EXPLAIN function DB cấu hình đạt. Chưa đối chiếu tỷ giá hoặc function thật trên dữ liệu đại diện. |
| P07 | Danh mục và hệ thống | Đang làm | Đã chuyển tìm danh mục/dropdown tiền tệ và tìm danh mục đơn vị; test mock và PostgreSQL cục bộ đạt. Quyết định tạm: user đăng nhập xem tất cả đơn vị; chưa đối chiếu dữ liệu đại diện hoặc quyền chức năng. |
| P08 | Người dùng và quyền | Đang làm | Login nâng cấp dần mật khẩu sang Argon2id trong bảng riêng, có test mock và PostgreSQL cục bộ; cột mã hóa cũ vẫn tồn tại. Người dùng đã tạo hai bảng trong `dbo`; chưa kiểm thử ghi/auth thật trên DB cấu hình. |
| P09 | Chứng từ/kế toán/tài chính | Chưa làm | Chưa đối chiếu chức năng, procedure hoặc dữ liệu. |
| P10 | Mua/bán/công nợ/thuế | Chưa làm | Phân loại nghiệp vụ mới là giả thuyết, cần xác nhận. |
| P11 | Kho, giá vốn, tài sản, công cụ | Chưa làm | Cần dữ liệu chuẩn và quy tắc đồng thời. |
| P12 | Báo cáo, xuất file, batch | Chưa làm | Chưa chọn cơ chế job, chưa so sánh báo cáo cũ. |
| P13 | Hiệu năng, bảo mật, UAT, cutover | Chưa làm | Chưa có mục tiêu tải, môi trường hoặc kết quả nghiệm thu. |
| P14 | Vận hành sau chuyển đổi | Chưa làm | Chưa có runbook, SLO, backup/restore được kiểm chứng. |

## Ưu tiên session tiếp theo

1. Khởi động lại API để dùng schema `dbo`; xác nhận môi trường và secret tương thích trước khi kiểm thử auth thật hoặc mở cho client.
2. Hoàn thiện phân quyền theo chức năng/đơn vị, logout/thu hồi phiên và kiểm thử giao dịch bổ sung; guard chỉ yêu cầu token và phiên còn hạn.
3. Đối chiếu các API tiền tệ/đơn vị trên dữ liệu thử được phép; đánh giá lại phạm vi xem tất cả đơn vị trước production và tiếp tục migrate từng lát cắt.

## Chặn / quyết định mở

- `.env.local` trỏ tới PostgreSQL 17.11; người dùng đã tạo bảng phiên/hash trong `dbo`. Đã kiểm tra metadata, quyền và `EXPLAIN`; đã cập nhật tài khoản quản trị theo xác nhận, chưa đối chiếu dữ liệu nghiệp vụ. PostgreSQL 18 cục bộ riêng dùng cho kiểm thử ghi tự động.
- `LEGACY_AUTH_SECRET` đã được tạo ngẫu nhiên trong `.env.local` theo yêu cầu; chưa xác nhận trùng secret backend cũ, nên chưa thể dùng để giải mã mật khẩu cũ hoặc xác minh token cũ nếu hai giá trị khác nhau.
- Đã cập nhật tài khoản quản trị hiện có và hash theo xác nhận của người dùng; chưa thử login thực tế, mật khẩu được chọn yếu và secret có thể không tương thích với backend cũ.
- Người dùng quyết định **tạm thời cho người đã đăng nhập xem tất cả đơn vị** qua danh mục đơn vị. Chưa lọc theo đơn vị được gán; cần rà lại quyền và phạm vi dữ liệu trước production.
- npm báo cấu hình `python` không được nhận diện và script cài đặt esbuild/argon2 chưa được duyệt, dù native binding và test hiện đạt. `crypto-js` đã ngừng bảo trì và vẫn cần để đọc mật khẩu cũ; hash bổ sung không xóa bản mã có thể giải mã. Cần kế hoạch cutover, đặt lại/nâng cấp mật khẩu còn lại, rate limiting và benchmark Argon2id trước production.
- Chưa xác định phạm vi sản phẩm, frontend/client ngoài repo, chủ nghiệp vụ, deadline, ngân sách, tải mục tiêu, mô hình triển khai và identity provider.
- Migration PostgreSQL cũ dở dang; tài liệu cũ ghi tạm hoãn xử lý race condition/constraint/locking. Chưa xem đây là đạt chuẩn production.
- `v_dmtd`, `v_dmtd2`, `v_dmtd3` thiếu filter đơn vị theo ghi chú schema; cần xác nhận phạm vi dữ liệu và phân quyền.
- `awa-next` có repository Git riêng; giữ nguyên thay đổi đã staged và chưa staged của workspace.
