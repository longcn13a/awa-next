# Kiểm kê route, policy và luồng login

Khảo sát tĩnh ngày 2026-11-29 trên `D:\Project\AWA\awa-be`, commit `5bb825d9ef3186ebcb51a7bb0944b0cc8eb55853`; working tree backend sạch khi khảo sát. Đây là ảnh chụp source, không phải bằng chứng route/policy thực tế sau khi Sails khởi động hoặc cấu hình deployment được hợp nhất.

## Danh mục có thể tái tạo

- [ROUTE_INVENTORY.csv](generated/ROUTE_INVENTORY.csv): 858 khai báo route đang hoạt động trong `config/routes.js`, kèm dòng, action, đường dẫn file và các mẫu policy khớp theo quy tắc so sánh tĩnh bên dưới. Không có key route trùng; cả 858 action đều có file controller tương ứng. GET 194, PUT 468, POST 94, DELETE 102.
- [POLICY_INVENTORY.csv](generated/POLICY_INVENTORY.csv): 261 mapping đang hoạt động trong `config/policies.js`, kèm dòng, key và giá trị nguyên văn; không có key trùng. [POLICY_FILES.csv](generated/POLICY_FILES.csv) liệt kê cả 5 file policy: `is-super-admin` không được nhắc trong mapping tường minh; không kết luận nó không thể được dùng ở nơi khác.
- [ACTION_CANDIDATES.csv](generated/ACTION_CANDIDATES.csv): 859 file JS dưới `api/controllers`, coi đường dẫn tương đối là action **ứng viên**, không khẳng định Sails công bố mọi file thành route. `connection/test` là file duy nhất không có route tường minh trong bảng; route connection trong `routes.js` đã comment. `config/blueprints.js` tắt REST/shortcuts, còn `actions: false` bị comment; phải kiểm tra bảng route của runtime trước khi loại trừ route tự sinh, đặc biệt action connection.
- Tạo lại từ `awa-next`: `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/inventory-routes.ps1`. Script từ chối các khai báo key đang hoạt động không đúng dạng nó hỗ trợ; CSV là ảnh chụp, cần tạo lại sau thay đổi source.

Script so action với policy key chính xác hoặc tiền tố của key kết thúc `/*`; CSV liệt kê mọi mẫu khớp, không áp dụng thứ tự ưu tiên, mặc định, override môi trường hoặc semantics nội bộ Sails. Có 191 route không khớp mẫu theo phép tính này: 133 action `k08`, 51 `k01`, 6 `report`, 1 `user`. Ví dụ policy `k010115/*` khác action `k01/k010115/financial-year`; policy `report/*` đang comment. **Không coi các số này là số endpoint công khai**: cần xác minh identity, middleware, policy mặc định và runtime. Đây là điểm cần ưu tiên review an toàn, bao gồm `user/division`.

## Luồng login trong code

1. `config/routes.js` khai báo `PUT /user/login` → `user/login`; `config/policies.js` ánh xạ `token-auth-login`. Policy lấy header `token`, kiểm tra độ dài và `sails.helpers.decrypt` trả đối tượng có `id`; policy không tự kiểm tra trường `expiredAt` như `token-auth`. Helper dùng JWT verify; cần kiểm chứng hết hạn JWT và trường ứng dụng riêng khi chạy.
2. `api/controllers/user/login.js` lấy `username`, `password`, `division` từ `req.allParams()`, yêu cầu username/password và lấy auth từ token bằng `sails.helpers.auth`. `userService.loginUsername` bind username/email vào SQL Server `userinfo`, chỉ lấy tài khoản có trạng thái phù hợp. `api/services/mssql.js` dùng driver SQL Server; không có nhánh PostgreSQL trong đường gọi này.
3. Service giải mã mật khẩu lưu trữ bằng `decryptClient` rồi so sánh với input. Với user không phải admin, controller tách `ma_dvcs` và kiểm tra division; với admin, nhánh này bỏ qua kiểm tra. Nếu division thiếu hoặc không phải chuỗi, nhánh dùng `division.trim()` có thể lỗi khi được thực thi; cần test runtime.
4. Khi hợp lệ, controller cập nhật bản ghi `Auth` qua `authService.edit`, đặt `expiredAt` sau 10 ngày, thêm `user_id`/`user_name` vào payload và ký token. `Auth` là model Waterline; datastore thực tế tùy cấu hình runtime. Sau đó `res.ok(result)`; với nhánh JSON trong `api/responses/ok.js`, `result` không có thuộc tính `data` nên response bọc `{code, message, data: {user, token}}`. Response thực tế phụ thuộc nhánh content negotiation; comment API ví dụ có hình dạng khác, cần contract test.
5. Lỗi thiếu input trả `USER001`/`USER002`; sai tài khoản hoặc không tìm thấy bản ghi auth đi tới `VALIDATE004`, sai đơn vị đi tới `USER003`. `mssql.query` có thể trả đối tượng lỗi thay vì throw; `loginUsername` coi kết quả không có recordset là không tìm thấy user, nên lỗi DB có thể bị che thành lỗi login. Cần kiểm thử nhánh lỗi và thời hạn/thu hồi phiên, không suy ra từ static review.

Mật khẩu giải mã được và policy có nhánh log token/secret là rủi ro cần xử lý trong thiết kế migration; không thay code cũ trong khảo sát này. Không thấy test trực tiếp cho controller login hoặc policy login trong lượt tìm kiếm `test/`; không đồng nghĩa toàn bộ hệ thống thiếu test ở nơi khác.

## Khảo sát token và danh sách đơn vị

Các ghi chú dưới đây là khảo sát tĩnh bổ sung cho luồng login, chưa xác minh runtime:

- `GET /auth/get-token` gọi `authService.add`, tạo bản ghi `Auth`, mã hóa payload và đặt hạn 10 ngày. Datastore thực tế phụ thuộc cấu hình triển khai.
- `PUT /auth/check-token` giải mã token và đặt lại `expiredAt` 10 ngày; action không tự kiểm tra phiên hoặc DB.
- `GET /user/division` gọi `dmdvcsService.getAll()` qua `mssql.query`, đọc ba cột từ `dmdvcs` mà không thấy filter/sort ở câu SQL. Không tìm thấy mapping policy riêng trong cấu hình tĩnh; điều đó không chứng minh route công khai.
- Chưa xác minh caller, semantics token/phiên, cấu hình datastore runtime hoặc test trực tiếp cho các endpoint này. `user/division` và các nhánh auth cần được kiểm tra trong môi trường an toàn trước khi quyết định contract/quyền.

## Caller đã tìm

Tìm chuỗi route và tên liên quan trong source có thể tìm kiếm của `awa-be`, `awa-next`, `awa-report` (bỏ file lock, sourcemap và tài liệu API sinh): chỉ thấy cấu hình route, controller và tài liệu khảo sát; chưa tìm được frontend gọi login/token/division. `awa-report` chứa tài nguyên báo cáo, không tìm thấy caller các route đó. Tìm literal không bao quát URL ghép động, cấu hình ngoài repo, source bị ignore hay client/deployment bên ngoài; không kết luận API không được sử dụng. Cần vị trí frontend/client hoặc telemetry đã khử nhạy cảm để xác nhận caller, header, thứ tự request và contract.

## Chưa kiểm chứng

Chưa khởi động Sails, in route thực tế, chạy test policy/contract, kiểm tra gateway/reverse proxy, database, frontend, quyền theo đối tượng/đơn vị hay dữ liệu đại diện. Chưa xác minh route sinh tự động, hiệu lực từng wildcard hoặc policy mặc định. Tiếp theo cần môi trường runtime an toàn và client thực tế để kiểm tra những điểm đó trước khi quyết định thay đổi contract hoặc bảo mật.
