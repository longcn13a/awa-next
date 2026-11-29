# Bảng tiến độ AWA Next

Cập nhật: 2026-11-29 (Asia/Bangkok). Đây là nguồn trạng thái chính; chi tiết từng lần làm ở [SESSION_LOG.md](SESSION_LOG.md). Tỷ lệ theo số đầu việc không đại diện tỷ lệ chức năng hoàn thành. Không có lịch cam kết hoặc nhân sự được xác nhận.

| ID | Hạng mục | Trạng thái | Bằng chứng / phần còn thiếu |
|---|---|---|---|
| P00 | Xác lập mục tiêu, ranh giới, kế hoạch và bàn giao | Đang làm | Đã tạo bộ tài liệu; cần chủ sản phẩm xác nhận phạm vi và thứ tự nghiệp vụ. |
| P01 | Khởi tạo NestJS | Đang làm | Có source tối thiểu và test health; chưa cài dependency, chưa có lockfile, chưa build/chạy do Node/npm không có trong PATH. |
| P02 | Kiểm kê API, caller, schema và procedure | Chưa làm | Có danh sách nhóm trong BUSINESS_INVENTORY; chưa lập danh mục từng chức năng, không coi mapping suy đoán là đã xác minh. |
| P03 | Kiến trúc, hợp đồng API và quy tắc dữ liệu | Chưa làm | Có đề xuất ban đầu trong MASTER_PLAN; cần ADR, đối chiếu FE, decimal và cơ chế chuyển đổi. |
| P04 | Nền tảng bảo mật, cấu hình, logging và DB | Chưa làm | Chưa có kết nối DB, auth, phân quyền hoặc secret manager. |
| P05 | Kiểm thử, CI, quan sát và môi trường | Chưa làm | Chưa có CI, integration test hay môi trường được xác nhận. |
| P06 | Pilot một luồng end-to-end | Chưa làm | Lựa chọn luồng pilot chờ kiểm kê và xác nhận chủ nghiệp vụ. |
| P07 | Danh mục và hệ thống | Chưa làm | Chưa migrate API hoặc xác minh hành vi. |
| P08 | Người dùng và quyền | Chưa làm | Cần xác định identity provider, chuyển mật khẩu và ma trận quyền. |
| P09 | Chứng từ/kế toán/tài chính | Chưa làm | Chưa đối chiếu chức năng, procedure hoặc dữ liệu. |
| P10 | Mua/bán/công nợ/thuế | Chưa làm | Phân loại nghiệp vụ mới là giả thuyết, cần xác nhận. |
| P11 | Kho, giá vốn, tài sản, công cụ | Chưa làm | Cần dữ liệu chuẩn và quy tắc đồng thời. |
| P12 | Báo cáo, xuất file, batch | Chưa làm | Chưa chọn cơ chế job, chưa so sánh báo cáo cũ. |
| P13 | Hiệu năng, bảo mật, UAT, cutover | Chưa làm | Chưa có mục tiêu tải, môi trường hoặc kết quả nghiệm thu. |
| P14 | Vận hành sau chuyển đổi | Chưa làm | Chưa có runbook, SLO, backup/restore được kiểm chứng. |

## Ưu tiên session tiếp theo

1. Xác minh Node 24/26 LTS và npm trong môi trường được phép; trong `awa-next/`, cài dependency và tạo lockfile; chạy `npm run typecheck`, `npm test`, `npm run build`, kiểm tra `npm audit` và smoke test. Sửa lỗi nếu có, ghi phiên bản, kết quả và giới hạn. Không tuyên bố khung chạy được khi chưa chạy.
2. Kiểm kê tự động và rà thủ công `../config/routes.js`, controllers, policies, service, routine và test; tạo bảng từng endpoint/action/caller/service/database/quyền/test và trạng thái, giữ nhận định chưa xác minh.
3. Chọn một luồng pilot chỉ sau khi hiểu caller và contract, tránh dữ liệu nhạy cảm; chốt tiêu chí đầu ra cùng người phụ trách nghiệp vụ.

## Chặn / quyết định mở

- Thiếu Node/npm trong PATH của session khởi tạo; có thể là giới hạn máy chạy, chưa kết luận các máy khác.
- Chưa xác định phạm vi sản phẩm, frontend/client ngoài repo, chủ nghiệp vụ, deadline, ngân sách, tải mục tiêu, mô hình triển khai và identity provider.
- Migration PostgreSQL cũ dở dang; tài liệu cũ ghi tạm hoãn xử lý race condition/constraint/locking. Chưa xem đây là đạt chuẩn production.
- `v_dmtd`, `v_dmtd2`, `v_dmtd3` thiếu filter đơn vị theo ghi chú schema; cần xác nhận phạm vi dữ liệu và phân quyền.
- Tạo project trong `awa-next/` là giả định vị trí trong workspace; chưa tạo repository Git riêng.
- `.gitignore` ở repository cha hiện có thay đổi sẵn và bỏ qua `/awa-next`; vì vậy dự án mới không xuất hiện trong `git status` và chưa được Git theo dõi. Không tự ghi đè thay đổi này; cần quyết định nơi lưu/version control trước khi bàn giao qua Git.
