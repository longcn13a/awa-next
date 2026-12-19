# Tasks

## 1. Xác minh nguồn và hợp đồng

- [x] 1.1 Dùng kết nối được phép tới PostgreSQL phi production ở chế độ chỉ đọc để xác nhận cột/kiểu/khóa của `dbo.dmtknh`, `dbo.v_dmtknh`, metadata tham chiếu và semantics tĩnh `CheckDeleteListId`; ghi nguồn/kết quả, helper thiếu và quyết định kiểm tra `cdtk` trong `design.md`.
- [x] 1.2 Rà route, policy, controller/service legacy và caller trong repository; xác nhận field/query, khác biệt default sort, sửa contract trong spec trước khi code. OpenAPI/Postman được sinh từ NestJS sau khi đăng ký route ở task 2.1.

## 2. Chuyển đọc và tìm kiếm

- [x] 2.1 Triển khai `GET /k030415/get` và `PUT /k030415/search` trong controller/repository; thêm HTTP/unit tests cho auth token-only đã được chọn, validation, not-found, empty result, defaults, giới hạn phân trang, allowlist và bind search text; cập nhật OpenAPI/Postman cho hai route và chạy các test mới.

## 3. Chuyển thao tác ghi

- [x] 3.1 Triển khai `POST /k030415/add` (ghi `status='1'` theo quyết định người dùng) và `PUT /k030415/update` bằng SQL tham số hóa trong transaction; lấy actor từ token, ghi audit cùng transaction; thêm HTTP/repository tests cho bắt buộc/trùng/không tồn tại, cập nhật một phần và nhánh rollback khi audit lỗi; cập nhật OpenAPI/Postman cho hai route. Commit/rollback DB thật tiếp tục được xác minh ở task 4.1.
- [x] 3.2 Triển khai `DELETE /k030415/delete` với kiểm tra tham chiếu đã xác minh ở task 1.1 và audit cùng transaction; thêm tests cho được phép/bị chặn/không có dòng/lỗi audit và nhánh rollback; không bỏ kiểm tra nếu source routine chưa đủ. Commit/rollback DB thật tiếp tục được xác minh ở task 4.1.

## 4. Kiểm chứng tích hợp

- [ ] 4.1 Chạy PostgreSQL integration trên DB synthetic riêng cho cả năm route, bao gồm kết quả đọc/tìm kiếm, ghi, kiểm tra tham chiếu, audit, commit và rollback; ghi rõ fixture không thay thế đối soát nghiệp vụ.
- [x] 4.2 Chạy `npm test`, `npm run typecheck`, `npm run build`, sinh/kiểm tra OpenAPI và `openspec validate --all --strict`; cập nhật `docs/PROGRESS.md` và thêm `docs/SESSION_LOG.md` với lệnh, kết quả, blocker/rủi ro và các giới hạn nghiệm thu. Integration PostgreSQL synthetic được theo dõi riêng ở task 4.1.
