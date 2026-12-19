# Proposal

## Why

Backend cũ đã đăng ký `PUT /k021901/replace`, nhưng AWA Next chưa triển khai route này. Việc hoàn tất sẽ khép lại phần API K021901 còn thiếu. Tuy nhiên, chỉ được triển khai sau khi xác minh hành vi thay đổi dữ liệu từ routine và cấu hình metadata, không suy luận từ tên endpoint.

## What Changes

- Chuyển hành vi thay mã tài khoản đã được xác minh sang AWA Next, giữ hợp đồng API đã thống nhất và các tác động dữ liệu bắt buộc.
- Yêu cầu quyền `edit` trên menu `02.19.01` theo lựa chọn rõ ràng của người dùng; quyền này chặt hơn chính sách chỉ yêu cầu đăng nhập ở backend cũ.
- Sau khi xác minh đầy đủ hành vi, chuyển logic nghiệp vụ của routine vào ứng dụng bằng SQL có tham số, transaction phù hợp và xử lý audit.
- Bổ sung kiểm thử quyền, validation, transaction, rollback và hợp đồng; ghi lại mọi khác biệt tương thích đã được duyệt.
- Dùng định nghĩa đầy đủ của `ChangeOrIncludeTK`, cấu hình `dmdm` cho `dmtk0` và định nghĩa `smdm_update_search` làm cơ sở xác minh hành vi và hoàn thiện kế hoạch triển khai.
- Không giữ cách lấy actor audit từ tham số request như backend cũ; phải lấy actor từ identity được xác thực phía máy chủ.

## Capabilities

### New Capabilities

- `account-catalog`: Quản lý danh mục tài khoản, bao gồm thay mã tài khoản và các tham chiếu đã cấu hình theo hành vi được xác minh.

### Modified Capabilities

- Không có.

## Impact

- Bằng chứng backend cũ (chỉ đọc): `awa-be/config/routes.js`, `awa-be/config/policies.js`, `awa-be/api/controllers/k02/k021901/replace.js` và `awa-be/api/services/k02/k021901Service.js`.
- AWA Next: bổ sung route thay mã K021901 cùng xử lý ứng dụng/repository; cập nhật kiểm tra route, OpenAPI và Postman khi phù hợp.
- Phụ thuộc dữ liệu: `dbo.dmtk0`, cấu hình `dbo.dmdm` liên quan, các bảng/cột tham chiếu, trường tìm kiếm và audit. Tác động cụ thể cần dựa trên định nghĩa routine và cấu hình đã kiểm tra.
- Không ghi dữ liệu production, thay schema hoặc triển khai trong change này trước khi được yêu cầu và có quyền phù hợp.
