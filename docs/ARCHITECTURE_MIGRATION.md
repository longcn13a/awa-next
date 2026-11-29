# Kiến trúc migration và giảm lặp

Trạng thái: định hướng đang áp dụng, chưa phải xác nhận hoàn tất migration. Source `awa-be` là căn cứ cho hành vi; endpoint chỉ được đánh dấu xong khi có bằng chứng contract, quyền và dữ liệu tương ứng. Không cần khảo sát caller thực tế theo chỉ đạo hiện tại.

## Ranh giới một module

`HTTP controller → application service → repository/adapter → PostgreSQL`

- **Controller:** khai báo route, định dạng request/response cũ, validation đầu vào và metadata OpenAPI. Không viết SQL hoặc quyết định nghiệp vụ tại đây.
- **Service/use case:** tổ chức các bước nghiệp vụ, kiểm tra quyền, chọn transaction và xử lý điều kiện thành công/thất bại. Không dựa vào mã SQL được ghép từ input.
- **Repository/adapter:** sở hữu câu SQL có tham số, mapping kiểu dữ liệu và hợp đồng kết quả; trả kết quả rõ ràng để service quyết định hành vi. Routine có adapter riêng khi cần xác định signature, cursor và side effect.
- **Nền tảng dùng chung:** kết nối/pool, transaction, log an toàn, kiểm tra auth, validation và response tương thích khi đã xác định contract dùng chung. Phần được tái sử dụng không chứa quy tắc của riêng một phân hệ.

Áp dụng repository pattern và dependency injection để tách nghiệp vụ khỏi driver, giúp test các nhánh mà không giả định mock là DB thật. Dùng strategy hoặc factory chỉ khi có ít nhất hai biến thể nghiệp vụ đã được chứng minh; tránh thêm lớp chỉ để đủ tên pattern.

## Căn cứ và giới hạn gom code

- Hai controller tìm kiếm danh mục `k012050/search-currency-list` và `k012051/search-unit-list` có cùng cách đọc phân trang/từ khóa nhưng khác cột tìm kiếm và service. Trước khi dùng helper chung cần kiểm tra contract `select`, `sort`, `%`, phân trang, filter đơn vị, quyền và các nhánh lỗi; identifier SQL phải qua allowlist riêng cho từng module. Không mặc định cho client chọn cột hoặc biểu thức SQL tùy ý.
- Các service cũ thường lặp SQL/transaction/audit nhưng có khác biệt nguồn DB, thứ tự, procedure, số dòng và cách trả lỗi. Không dùng một `BaseCrudService` để che khác biệt này. Chỉ rút các bước lặp đã được kiểm tra; quy tắc audit và transaction phải hiện rõ ở use case.
- Kết quả `rows`, `rowCount`, lỗi, commit/rollback, precision, NULL và thời gian là một phần hợp đồng khi migrate. Giá trị numeric tài chính và hành vi PostgreSQL phải đối chiếu trước khi gom.
- Tách code không có nghĩa hành vi cũ đã an toàn: login hiện cập nhật phiên và hash trong một transaction, đã test rollback cục bộ; guard kiểm tra token và phiên còn hạn, nhưng chưa có logout, kiểm tra trạng thái tài khoản mỗi request, phân quyền đầy đủ, rate limit hay xử lý đồng thời. Cần thiết kế/test riêng trước production; không tự ý đổi locking/constraint đang được hoãn.

## Bước đã thực hiện

`auth.controller.ts` xử lý HTTP; `auth.service.ts` tổ chức token/login; `auth.repository.ts` chứa các câu SQL auth và dùng `DatabaseService`; `password.ts` đóng gói xác minh/nâng cấp mật khẩu. Đợt tách repository giữ nguyên SQL và luồng trả lỗi hiện có, không thay đổi schema hay contract. Test mock HTTP và integration PostgreSQL cục bộ được chạy lại; xem SESSION_LOG.

`UserTokenGuard` là bước dùng chung đầu tiên cho route yêu cầu user đã login; kiểm tra JWT, thông tin user, hạn token và phiên còn tồn tại/chưa hết hạn trong DB. `system/rates.controller.ts` và `rates.repository.ts` nối endpoint tỷ giá với routine PostgreSQL có tham số. Transaction login thực hiện cập nhật phiên và hash trên cùng client; rollback khi hash không ghi được hoặc lỗi DB. Chưa có API logout/thu hồi hoặc authorization theo đối tượng/đơn vị; login/check-token vẫn giữ các giới hạn expiry lịch sử đã ghi ở SESSION_LOG.

`catalog/currency.controller.ts` và `currency.repository.ts` chuyển lát cắt tìm danh mục tiền tệ. Danh sách cột select/sort được giới hạn theo service PostgreSQL cũ; từ khóa và phân trang dùng tham số. Còn giới hạn chọn: tối đa 1.000 dòng/trang, offset 1.000.000 và từ khóa 256 ký tự; lỗi DB trả 503, khác nhánh cũ. Chưa đối chiếu dữ liệu đại diện, quyền chi tiết hay kết quả SQL Server; `_` trong từ khóa vẫn là wildcard theo nhánh cũ.

`catalog/currency-dropdown.controller.ts` tái sử dụng `CurrencyRepository` để chuyển `GET /k010600/currency`, lọc `status = '1'`. `PUT /k012051/unit-list` đã được chuyển theo quyết định tạm thời: người đã đăng nhập xem tất cả đơn vị, không lọc theo đơn vị được gán. Đây là phạm vi truy cập rộng cần rà lại trước production, nhất là khi `select=*` trả nhiều trường thông tin đơn vị. `catalog/search-options.ts` gom validation, select/sort allowlist, phân trang và tạo pattern dùng chung cho hai tìm kiếm; mỗi repository vẫn giữ bảng, danh sách cột và điều kiện tìm riêng.

## Thứ tự tiếp theo

1. Hoàn thiện foundation auth/permission theo từng route, định nghĩa transaction và kiểm thử commit/rollback cho use case ghi; không mở endpoint nghiệp vụ khi thiếu bảo vệ.
2. Chọn một lát cắt danh mục cụ thể, ví dụ tìm kiếm tiền tệ `PUT /k012050/currency-list`; đối chiếu controller, policy, service PostgreSQL, validation, kiểu/precision và test. Xây endpoint theo module, thêm contract và đối chiếu với DB thử. Không giả định luồng đang chạy trên production chỉ vì source có route.
3. Sau khi có ít nhất hai lát cắt tương tự, trích helper đã chứng minh cho validation/phân trang/tìm kiếm, giữ allowlist và quy tắc riêng từng danh mục. Tái tạo OpenAPI/Postman sau mỗi route mới.
4. Lần lượt chuyển các luồng ghi và procedure có transaction, audit, kiểm thử rollback, đối soát dữ liệu và bảo mật; mở rộng shared component dựa trên sự lặp đã đo, không theo số lượng class.
