# Tasks

## 1. Chốt inventory và contract

- [x] 1.1 Đồng bộ `docs/BUSINESS_INVENTORY.md` và `docs/PROGRESS.md` theo 68 method/path, 20 module trong `awa-be/config/routes.js`; xác minh bảng route trong spec khớp cấu hình và toàn bộ 20 policy K03 là token + login-only.
- [x] 1.2 Với từng module, ghi caller tìm được, validation, response/error, dữ liệu đọc/ghi, routine/phụ thuộc, transaction và audit vào spec/design trước khi code; xác minh mỗi module có nguồn contract đủ hoặc blocker cụ thể.

## 2. Migrate danh mục và mã chức năng

- [x] 2.1 Giữ implementation K030415 cho đủ 5 route; HTTP/unit tests, OpenAPI/Postman và typecheck đã đạt. Xác minh evidence hiện có trong change `migrate-k030415-api`; PostgreSQL integration chuyển sang task 6.1.
- [x] 2.2 Migrate K030419 (`POST add`, `GET get`, `PUT search`, `PUT update`, `DELETE delete`); kiểm tra source/schema `dmtkchk`/`v_dmtkchk`, tham chiếu và audit, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [x] 2.3 Migrate K030416 (`add`, `get`, `search`, `update`, `delete`, `replace`); xác minh contract và logic thay mã/phụ thuộc trước code, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [x] 2.4 Migrate K030120 (`add`, `get`, `search`, `update`, `delete`); xác minh dữ liệu `cdku`/`v_cdku`, validation, tìm kiếm và tham chiếu, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [x] 2.5 Migrate K030124 (`PUT update`); lần theo caller/service và đầy đủ điều kiện cập nhật, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [x] 2.6 Migrate K030625 (`add`, `get`, `search`, `update`, `delete`); xác minh schema `dmtgntcl`/`v_dmtgntcl`, kỳ kế toán, tham chiếu và audit; tạo migration SQL thủ công dọn duplicate `(ma_nt, nam, ky)` giữ `stt_rec` thấp nhất (NULL xem như bằng nhau; nếu nhiều bản ghi đồng hạng thấp nhất thì rollback); map unique violation thành lỗi duplicate; thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module. Không tự áp dụng migration lên database.

## 3. Migrate API chứng từ và chi tiết

- [ ] 3.1 Migrate K030101 (`add`, `get`, `update`, `delete`, `master`, `detail`); xác minh toàn bộ bảng/routine nghiệp vụ, transaction và validation, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 3.2 Migrate K030102 (`add`, `get`, `update`, `delete`, `master`, `detail`, `get-hd`); xác minh toàn bộ bảng/routine nghiệp vụ, transaction và validation, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 3.3 Migrate K030103 (`add`, `get`, `update`, `delete`, `master`, `detail`); xác minh toàn bộ bảng/routine nghiệp vụ, transaction và validation, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 3.4 Migrate K030104 (`add`, `get`, `update`, `delete`, `master`, `detail`, `get-hd`); xác minh toàn bộ bảng/routine nghiệp vụ, transaction và validation, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 3.5 Migrate K030122 (`add`, `get`, `update`, `delete`, `master`, `detail`); xác minh toàn bộ bảng/routine nghiệp vụ, transaction và validation, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.

## 4. Migrate grid và truy vấn

- [ ] 4.1 Migrate `PUT /k030201/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 4.2 Migrate `PUT /k030202/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 4.3 Migrate `PUT /k030229/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 4.4 Migrate `PUT /k030343/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 4.5 Migrate `PUT /k030345/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 4.6 Migrate `PUT /k030348/grid`; xác minh input, query, filter, result/error contract và phụ thuộc, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.

## 5. Migrate tính toán và thay đổi còn lại

- [ ] 5.1 Migrate `PUT /k030605/calculate`; xác minh routine lồng, quy tắc kỳ, bảng đọc/ghi, transaction và audit trước code, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 5.2 Migrate `PUT /k030610/calculate`; xác minh routine lồng, quy tắc kỳ, bảng đọc/ghi, transaction và audit trước code, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.
- [ ] 5.3 Migrate `PUT /k030615/calculate`; xác minh routine lồng, quy tắc kỳ, bảng đọc/ghi, transaction và audit trước code, thêm HTTP/unit tests, cập nhật OpenAPI/Postman và chạy test module.

## 6. Kiểm chứng tích hợp sau khi migrate toàn K03

- [ ] 6.1 Chỉ sau khi task 2–5 hoàn tất và database synthetic riêng được xác nhận, kiểm chứng migration K030625 trước khi chạy PostgreSQL integration đủ 68 route; xác minh cleanup/unique enforcement, kết quả đọc/tìm kiếm, ghi, tham chiếu, audit, commit và rollback, gồm K030415; ghi rõ fixture không thay thế đối soát nghiệp vụ. Không ghi `csfa`.
- [ ] 6.2 Chạy `npm test`, `npm run typecheck`, `npm run build`, sinh/kiểm tra OpenAPI/Postman và `openspec validate --all --strict`; kiểm tra route coverage đủ 68 và cập nhật `docs/PROGRESS.md`/`docs/SESSION_LOG.md` với lệnh, môi trường, kết quả và giới hạn nghiệm thu.
