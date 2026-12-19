# Proposal

## Why

AWA Next chưa đăng ký các API K03; riêng K030415 có một lát cắt gọn gồm năm route đọc/tìm kiếm/thêm/sửa/xóa trên cùng danh mục. Chuyển trọn lát cắt này tạo batch đầu tiên có thể kiểm thử end-to-end, đồng thời xử lý an toàn truy vấn tìm kiếm và transaction/audit thay vì sao chép các rủi ro của legacy.

## What Changes

- Thêm vào AWA Next các route `POST /k030415/add`, `GET /k030415/get`, `PUT /k030415/search`, `PUT /k030415/update`, `DELETE /k030415/delete`.
- Chuyển truy cập `dbo.dmtknh` và `dbo.v_dmtknh` sang repository PostgreSQL với tham số bind; kiểm chứng schema và kiểu dữ liệu trước implementation.
- Giữ hợp đồng thành công và lỗi legacy ở mức đã xác minh; tìm kiếm theo `tk`/`ten_nh`, phân trang và sắp xếp được kiểm soát bằng allowlist. Sửa lỗi legacy: controller tạo `search.value` nhưng service chỉ đọc `where.params`, khiến search text không được bind; không nội suy `select`/`sort` do caller cung cấp và dựng predicate search cố định trong repository.
- Đặt thao tác ghi và audit trong cùng transaction; chỉ chuyển kiểm tra tham chiếu khi đã xác minh đủ logic của `CheckDeleteListId`.
- Giữ xác thực token và yêu cầu đăng nhập như policy legacy; theo quyết định người dùng, không thêm quyền menu theo hành động trong change này. Ghi rõ rủi ro là mọi tài khoản đăng nhập có thể thao tác danh mục.

### Phạm vi loại trừ

- Không migrate các mã K03 khác, không hoàn tất route K022105, không tạo framework migrate hàng loạt.
- Không thay schema, constraint hoặc locking; không truy cập/ghi dữ liệu production.
- Không tuyên bố parity hoặc nghiệm thu nghiệp vụ chỉ dựa trên mock/integration synthetic.

## Capabilities

### New Capabilities

- `accounting/k030415-catalog`: Hợp đồng API tìm kiếm và quản lý danh mục K030415 trong AWA Next.

### Modified Capabilities

- Không có.

## Impact

- AWA Next: controller, repository, đăng ký module, OpenAPI/Postman và test cho năm route.
- Legacy evidence: `awa-be/config/routes.js`, `awa-be/config/policies.js`, các controller `awa-be/api/controllers/k03/k030415/` và `awa-be/api/services/k03/k030415Service.js`.
- Blocker cần xử lý trước implementation: định nghĩa/semantics của routine `CheckDeleteListId` cho `dmtknh` và schema PostgreSQL của bảng/view. Routine này hiện chỉ được thấy qua caller; chưa tìm thấy định nghĩa trong source SQL đã kiểm tra.
