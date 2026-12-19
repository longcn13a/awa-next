# Proposal

## Why

AWA Next hiện mới có implementation K030415, trong khi `awa-be/config/routes.js` đang công bố 68 route K03 thuộc 20 module. Người dùng yêu cầu chuyển toàn bộ bề mặt API K03 để không tiếp tục phụ thuộc backend legacy; cần tổ chức theo từng module và giữ kiểm chứng PostgreSQL tích hợp đến sau khi hoàn tất migration code toàn K03.

## What Changes

- Migrate đủ 68 route đang khai báo trong `awa-be/config/routes.js`, gồm CRUD, master/detail, grid, calculate và replace của 20 module K03; giữ method/path và hợp đồng đã xác minh.
- Trước implementation từng module, đối chiếu controller/service, policy, caller, schema/routine và test; chuyển logic nghiệp vụ cần thiết vào AWA Next với SQL có tham số, transaction/audit theo yêu cầu đã xác minh.
- Bổ sung migration SQL thủ công riêng cho K030625 để dọn bản ghi trùng theo `(ma_nt, nam, ky)` (giữ dòng có `stt_rec` thấp nhất, xem các giá trị `NULL` là cùng khóa) và tạo unique constraint; chỉ tạo file trong repository, không tự áp dụng lên database.
- Giữ chính sách token + login-only cho toàn bộ K03, không thêm quyền menu/action theo quyết định của người dùng.
- Thêm controller/repository, validation/xác thực, HTTP/unit tests và cập nhật OpenAPI/Postman theo từng module. Không coi việc đăng ký route đơn thuần là migration hoàn tất.
- Hoàn tất migration code và kiểm tra theo module trước; chỉ sau đó chạy đợt PostgreSQL integration tổng hợp cho toàn bộ 68 route theo chỉ đạo người dùng.
- Giữ implementation K030415 hiện có trong phạm vi tổng thể; không tính phần này là business acceptance khi chưa qua integration và đối soát cần thiết.

### Phạm vi loại trừ

- Không migrate API ngoài K03, thay đổi frontend, sửa schema PostgreSQL ngoài unique constraint riêng cho K030625 hoặc triển khai production.
- Không tự động áp dụng migration SQL lên bất kỳ database nào trong change này.
- Không tuyên bố parity/acceptance chỉ dựa trên unit/mock tests hoặc integration synthetic.

## Capabilities

### New Capabilities

- `accounting/k03-api`: Hợp đồng API của 20 module K03 được công bố trong legacy, gồm 68 route; chi tiết hành vi, validation, quyền và kết quả phải được xác minh theo từng module trước khi implementation.

### Modified Capabilities

- Không có.

## Impact

- AWA Next: các module/controller/repository K03, đăng ký ứng dụng, validation/quyền, tests và tài liệu OpenAPI/Postman.
- SQL migration thủ công: file mới trong `sql/` để dọn duplicate K030625 và thêm unique constraint; cần được người có quyền áp dụng riêng sau khi xem trước tác động.
- Legacy evidence (chỉ đọc): `awa-be/config/routes.js`, `awa-be/config/policies.js`, `awa-be/api/controllers/k03/` và `awa-be/api/services/k03/`.
- Project tracking: cần đồng bộ inventory cũ đang ghi 50 API với 68 route definitions hiện có.
- Rủi ro/điểm chưa xác minh: semantics nghiệp vụ và dependencies khác nhau giữa các module; schemas, routine và fixture integration; caller thực tế phía frontend. Login-only cho toàn K03 đồng nghĩa mọi tài khoản đăng nhập có thể gọi API ghi. K030415 đã có code và unit/HTTP tests nhưng còn thiếu PostgreSQL integration.
