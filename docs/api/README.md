# OpenAPI và Postman cho AWA Next

`openapi.json` được sinh từ controller NestJS và metadata Swagger. `awa-next.postman_collection.json` được sinh từ OpenAPI đó, hiện gồm 75 route: health, auth, tỷ giá, danh mục và 65 dropdown. Xem `../DROPDOWN_INVENTORY.md` và `../DROPDOWN_SCOPE.md` để biết phạm vi và giới hạn.

## Sử dụng

1. Import `awa-next.postman_collection.json` trong Postman.
2. Thiết lập `baseUrl` và các biến `secret`, `username`, `password`, `division` trong Postman theo môi trường thử. Không commit hoặc xuất collection kèm credential thật. Secret phải trùng cấu hình auth đang chạy; tài khoản cũ còn cần secret tương thích để đọc mật khẩu cũ.
3. Gọi `GET /auth/get-token`, sau đó `PUT /user/login`. Script trong collection lưu token thành biến collection khi response JSON có `code: 200`; `PUT /auth/check-token` cũng cập nhật token. Tránh định nghĩa một biến `token` khác có phạm vi ưu tiên cao hơn che biến collection.
4. `PUT /auth/logout` nhận header `token` và thu hồi phiên hiện tại; các token cùng phiên không còn dùng được. `check-token` yêu cầu token và phiên còn hạn, token trả về không vượt quá hạn phiên.
5. Body login và check-token dùng biến mẫu; sau login có thể gọi các route tiền tệ và `PUT /k012051/unit-list` bằng token đã lưu. Các tham số query tương đương được tắt mặc định; ưu tiên body qua HTTPS. Lỗi nghiệp vụ có thể có HTTP 200, cần kiểm tra `code` trong JSON.

Theo quyết định tạm thời của người dùng, `PUT /k012051/unit-list` cho phép người đã đăng nhập xem **tất cả đơn vị**, không giới hạn theo đơn vị được gán. Cần xác nhận lại phạm vi và phân quyền trước production; kết quả mặc định có thể gồm các trường thông tin đơn vị.

Các route auth chỉ hoạt động khi có `LEGACY_AUTH_SECRET` và các bảng phiên/hash tương ứng trong database được cấu hình. Hai script SQL trong `sql/` chưa được áp dụng tự động; không chạy lên database khi chưa xác nhận đúng môi trường và quyền. Xem README dự án và PROGRESS trước khi kiểm thử ghi.

## Tạo lại

Sau khi cài dependency, chạy `npm run api:generate`. Lệnh build ứng dụng, tạo `openapi.json`, rồi chuyển sang collection. Chạy `npm test` để kiểm tra route thực tế khớp tài liệu và các tham số đăng nhập chính. Các JSON sinh tự động bị ghi đè khi tạo lại; lưu bản Postman có tùy biến hoặc dữ liệu riêng ở nơi khác.

Khi thêm route, bổ sung `@ApiOperation`, `@ApiHeader`, `@ApiBody` và các metadata Swagger phù hợp rồi tạo lại tài liệu. Bộ chuyển đổi collection hiện hỗ trợ header, query, JSON body, schema cơ bản và `$ref` cục bộ; các loại input, security scheme hoặc schema phức tạp mới cần mở rộng bộ chuyển đổi và kiểm thử. Nội dung ví dụ không thay thế validation runtime hoặc kiểm thử contract/database.

## Dropdown và danh sách lựa chọn

Các endpoint `GET /dropdown/*` và `GET /k010600/currency` hỗ trợ:

- `limit`: mặc định `50`, nhận từ `1` đến `100`.
- `offset`: mặc định `0`, tối đa `100000`.
- `search`: tìm chuỗi con không phân biệt hoa/thường trên các cột mã/tên được allowlist cho từng route; tối đa 100 ký tự.

Response giữ `data.rows` để tương thích và bổ sung `data.pagination` gồm `limit`, `offset`, `hasMore` và `nextOffset`. Dùng `nextOffset` cho trang kế tiếp; `null` nghĩa là đã hết dữ liệu. Trường `ma_dvcs` tiếp tục là filter tùy chọn ở route hỗ trợ, không phải kiểm tra quyền. Theo quyết định hiện tại, user đã đăng nhập vẫn xem được nhiều đơn vị; cần xác nhận policy trước khi production.

Các endpoint này cache in-memory tối đa 30 giây, giới hạn 500 entry mỗi instance. Cache key dùng fingerprint token phiên, path và toàn bộ query đã chuẩn hóa; lỗi không được cache. Cache không chia sẻ giữa nhiều instance và không có invalidation sớm. Các field trả về dùng projection allowlist theo contract code hiện biết; câu truy vấn ngoài chỉ SELECT các cột đó trước khi dữ liệu được chuyển về ứng dụng. Một số SQL nguồn vẫn dùng `SELECT *` bên trong; cần metadata/schema và đối chiếu client để xác minh PostgreSQL có thể loại bỏ cột dư trong plan.
