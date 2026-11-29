# Khảo sát ban đầu: token và danh sách đơn vị

Khảo sát tĩnh ngày 2026-11-29 trên source `awa-be` trong workspace, chưa chạy server hoặc đối chiếu client và database. Đây là một lát cắt của P02, không phải danh mục đầy đủ hay hợp đồng đã nghiệm thu. Đường dẫn bên dưới tính từ repository `awa-be`.

| Route cấu hình | Action / policy khai báo | Luồng và dữ liệu đọc từ code | Caller / test |
|---|---|---|---|
| `GET /auth/get-token` | `auth/get-token`; `auth/*` → `secret-auth` | `api/controllers/auth/get-token.js` gọi `authService.add` → Waterline `Auth.create` rồi mã hóa dữ liệu token; response `res.ok({ data, token })`. Controller đặt `expiredAt` sau 10 ngày. Datastore thực tế cần xác minh theo cấu hình triển khai. | Chưa xác định client. Chưa tìm thấy test trực tiếp trong lượt tìm kiếm route. |
| `PUT /auth/check-token` | `auth/check-token`; `auth/*` → `secret-auth` | `api/controllers/auth/check-token.js` đọc `allParams().token`, kiểm tra độ dài và giải mã; đặt lại `expiredAt` sau 10 ngày rồi trả `res.ok({ token })`. Action không gọi service hoặc DB trực tiếp. Cần xác minh semantics JWT và trạng thái phiên khi chạy. | Chưa xác định client. Chưa tìm thấy test trực tiếp trong lượt tìm kiếm route. |
| `GET /user/division` | `user/division`; không thấy mapping riêng trong `config/policies.js` | `api/controllers/user/division.js` gọi `k01.dmdvcsService.getAll()` → `api/services/k01/dmdvcsService.js` dùng `mssql.query` chọn ba cột từ `dmdvcs`, không có filter hoặc sort trong câu SQL; trả `res.ok({ data })`. Việc DB adapter có chuyển hướng hay không cần kiểm tra đầy đủ. | Chưa xác định client. Test tên `vdmdvcs-dropdown-postgres.test.js` là service/view khác, không coi là test endpoint này. |

## Phạm vi và điểm cần xác minh

- Các dòng policy là cấu hình tĩnh, chưa xác nhận cách Sails áp policy thực tế, cấu hình theo môi trường hoặc bảo vệ bổ sung. `user/division` không có mapping riêng được tìm thấy; không kết luận endpoint công khai. `report/*` trong policies đang được comment và các wildcard nhóm `k01`/`k08` cần đối chiếu với action identity có tiền tố nhóm.
- `config/blueprints.js` tắt REST và shortcuts nhưng `actions: false` đang comment. Cần xác định các route tự sinh từ cấu hình và runtime trước khi coi danh mục route tường minh là đầy đủ.
- `secret-auth` có nhánh ghi giá trị header bí mật khi từ chối; `token-auth` và `token-auth-login` cũng có nhánh ghi token không hợp lệ. Đây là rủi ro lộ bí mật trong log cần xử lý theo phạm vi và chỉ đạo phù hợp; không ghi giá trị cụ thể vào hồ sơ.
- Tài liệu API nhúng trong các controller auth/division dùng đường dẫn khác route cấu hình; cần xác nhận client thực tế và response/error thay vì lấy comment làm contract.
- Search route trong source không xác định được frontend/caller; cần khảo sát client ngoài repository. Chưa đối chiếu quyền theo đơn vị, biến thể cấu hình, lỗi DB, token bị thu hồi/hết hạn hay dữ liệu đại diện.
- Các test có tên liên quan đến `dmdvcs` được tìm thấy chủ yếu cho delete/audit hoặc `v_dmdvcs`; chưa chứng minh hành vi `getAll` hay endpoint division. Không chạy test trong session này.

## Tiếp theo

Kiểm kê toàn bộ route tường minh và action/policy, rà route tự sinh; sau đó lần theo login và caller thực tế, test quyền/contract và xác định nguồn DB cho từng môi trường trước khi chọn pilot.
