# Nhật ký session

Ghi mới nhất lên đầu; không ghi credential, token, dữ liệu khách hàng hoặc chi tiết có thể tiết lộ bí mật.

## 2026-11-29 — Danh mục đơn vị và quyết định phạm vi tạm thời

- **Quyết định của người dùng:** tạm cho người đã đăng nhập xem tất cả đơn vị; ghi nhận phạm vi rộng cần đánh giá lại trước production, không mặc định đây là phân quyền cuối cùng.
- **Thay đổi:** migrate `PUT /k012051/unit-list` từ controller/service cũ sang PostgreSQL, thêm guard, select/sort allowlist theo metadata `dbo.dmdvcs`, bind tìm kiếm và phân trang. Gom validation/tạo pattern dùng chung với tìm tiền tệ vào `catalog/search-options.ts`; giữ từng bảng, cột và điều kiện riêng. Cập nhật OpenAPI/Postman tám route.
- **Kiểm thử:** typecheck, build và 10 test đạt; test mock xác nhận người chưa đăng nhập bị từ chối, dữ liệu hai đơn vị được trả, chặn identifier không hợp lệ và bind tham số. PostgreSQL 18 cục bộ riêng kiểm tra hai đơn vị giả và `%` literal; `EXPLAIN` search/count và metadata đạt trên database cấu hình mà không đọc/ghi dữ liệu nghiệp vụ.
- **Giới hạn:** không lọc theo đơn vị được gán theo chỉ đạo; `select=*` có thể trả trường thông tin đơn vị. Giới hạn mới tối đa 1.000 dòng/trang, offset 1.000.000, từ khóa 256 ký tự; lỗi DB trả 503. Chưa đối chiếu kết quả SQL Server/PostgreSQL trên dữ liệu đại diện, quyền theo chức năng hoặc hành vi collation/ngày/NULL.
- **Bước tiếp:** xác nhận phân quyền cuối cùng và test đối chiếu dữ liệu thử; tiếp tục migrate các luồng tiếp theo theo module.

## 2026-11-29 — Dropdown tiền tệ và kiểm tra phiên

- **Phạm vi:** migrate `GET /k010600/currency`, tái sử dụng repository tiền tệ và lọc status như source cũ. Guard của các route được bảo vệ kiểm tra thêm sự tồn tại và hạn phiên trong `dbo.awa_auth_sessions`; phiên thiếu/hết hạn bị từ chối. Không mở tìm danh mục đơn vị khi phạm vi truy cập chưa được xác nhận.
- **Kiểm tra:** build, typecheck và 9 test đạt; PostgreSQL 18 cục bộ riêng xác nhận dropdown chỉ trả dòng status phù hợp và từ chối token có session không tồn tại. `EXPLAIN` dropdown và lookup phiên đạt trên DB cấu hình, không đọc hay ghi dữ liệu nghiệp vụ tại đó. Cập nhật OpenAPI/Postman bảy route.
- **Khác biệt/giới hạn:** route được bảo vệ phát sinh thêm một lần đọc DB; DB lỗi trả 503. Chưa có endpoint logout, thu hồi phiên theo người dùng, kiểm tra trạng thái user mỗi request hoặc phân quyền chức năng/đơn vị; login/check-token vẫn có giới hạn expiry lịch sử. Không khẳng định authorization đầy đủ hay đã đối chiếu dữ liệu thực.
- **Bước tiếp:** thiết kế logout/thu hồi và phân quyền, đối chiếu dữ liệu tiền tệ trên môi trường thử, xác nhận phạm vi dữ liệu đơn vị trước khi migrate tìm danh mục đơn vị.

## 2026-11-29 — Tìm danh mục tiền tệ

- **Phạm vi:** migrate `PUT /k012050/currency-list` theo controller và service PostgreSQL cũ, dùng guard token đã login, repository riêng, allowlist 43 cột cho select/sort, bind từ khóa/phân trang, cập nhật OpenAPI/Postman. Không tạo generic CRUD.
- **Kiểm thử:** typecheck, 8 test và build đạt; test HTTP mock chặn token thiếu và SQL injection trong identifier, kiểm tra bind tham số, numeric và DB lỗi. PostgreSQL 18 cục bộ riêng kiểm tra API với bảng `dbo.dmnt` và dữ liệu giả, gồm tìm `%` literal. Trên DB cấu hình chỉ đọc metadata xác nhận 43 cột và EXPLAIN truy vấn mẫu; không đọc dữ liệu nghiệp vụ hoặc ghi DB cấu hình.
- **Khác biệt/giới hạn:** giới hạn mới là 1.000 dòng/trang, offset 1.000.000 và 256 ký tự từ khóa; lỗi DB trả 503 thay vì lỗi nghiệp vụ HTTP 200. `_` vẫn là wildcard như service cũ. Guard chưa kiểm tra quyền chức năng/đơn vị hay session thu hồi; chưa đối chiếu kết quả với SQL Server và dữ liệu đại diện.
- **Bước tiếp:** kiểm thử đối chiếu trên dữ liệu được phép, hoàn thiện authorization và khảo sát một danh mục thứ hai trước khi gom code tìm kiếm chung.

## 2026-11-29 — Guard, transaction login và tỷ giá

- **Phạm vi:** thêm guard kiểm tra JWT, hạn `expiredAt` và user đăng nhập cho `PUT /system/get-rates`; nối controller, repository và function PostgreSQL có tham số, cập nhật OpenAPI/Postman. Chưa thêm phân quyền theo vai trò/đơn vị hay cơ chế thu hồi phiên.
- **Transaction:** login cập nhật phiên và nâng cấp hash trên cùng client/transaction; trường hợp không cập nhật hash hoặc DB lỗi rollback thay vì để phiên cập nhật dở. Không thay đổi schema/locking; chưa giải quyết race/concurrency theo yêu cầu lịch sử.
- **Kiểm tra:** typecheck, 7 test và build đạt; HTTP mock test token thiếu/sai/hết hạn/chưa login, validation, parameter binding, response và lỗi DB. PostgreSQL 18 cục bộ riêng xác nhận commit login, rollback khi bị từ chối và khi DB lỗi, đồng thời gọi API tỷ giá với function giả. `EXPLAIN` trên DB cấu hình xác nhận gọi được signature routine nhưng không thực thi/đối chiếu số liệu. Không ghi DB cấu hình.
- **Khác biệt/giới hạn:** lỗi DB tỷ giá trả 503 thay vì giả thành công với `false`; input sai kiểu hoặc quá dài bị từ chối. Function giả không kiểm chứng logic hay tỷ giá thật; số tài chính vẫn chuyển sang JS number theo hệ cũ và chưa đối chiếu độ chính xác. Guard chưa kiểm tra session đã thu hồi, quyền theo chức năng/đơn vị; chưa có test tải, concurrency hay kiểm tra DB thật trên dữ liệu đại diện.
- **Bước tiếp:** hoàn thiện authorization/thu hồi phiên và kiểm thử; đối chiếu function tỷ giá trên dữ liệu thử được phép; tiếp tục migration danh mục theo từng lát cắt.

## 2026-11-29 — Kiến trúc migration và tách repository auth

- **Phạm vi:** rà các controller tìm kiếm danh mục và service DB cũ, đề xuất module/controller/service/repository và thứ tự giảm lặp; không xây generic CRUD khi các quyền, cột và quy tắc chưa được đối chiếu.
- **Thay đổi:** thêm `docs/ARCHITECTURE_MIGRATION.md` và `src/auth/auth.repository.ts`; chuyển SQL từ `auth.service.ts` sang repository, đăng ký provider trong `app.module.ts`. Giữ nguyên query, tham số, thứ tự thao tác và response.
- **Kiểm tra:** typecheck, 6 test và build đạt. Kiểm thử auth HTTP, hash và rollback SQL đạt trên PostgreSQL 18 cục bộ riêng `awa_auth_test5`; script integration giữ kiểm tra host, cổng, user và tiền tố database thử. Không ghi database cấu hình.
- **Giới hạn:** chưa chứng minh auth sẵn sàng production, chưa thay đổi transaction/locking hoặc xử lý đầy đủ đồng thời; chưa migrate danh mục và chưa xác nhận dữ liệu nghiệp vụ. Tách code không thay thế đối chiếu nghiệp vụ/contract.
- **Bước tiếp:** thiết kế permission/transaction, sau đó khảo sát và chuyển một lát cắt danh mục, rút code chung khi có bằng chứng từ nhiều luồng.

## 2026-11-29 — Cập nhật tài khoản quản trị theo xác nhận

- **Phạm vi:** người dùng yêu cầu tạo tài khoản quản trị; sau khi phát hiện username đã tồn tại và nhận xác nhận, cập nhật mật khẩu tài khoản đang hoạt động và upsert hash Argon2id tương ứng trong cùng transaction trên database cấu hình.
- **Kiểm tra:** trước khi commit đối chiếu số dòng, ciphertext, fingerprint và xác minh hash; commit thành công. Không ghi mật khẩu, hash hoặc credential vào nhật ký. Chưa gọi API đăng nhập thật.
- **Giới hạn:** ciphertext được tạo theo secret AWA Next hiện cấu hình; chưa xác nhận secret tương thích với backend cũ. Mật khẩu do người dùng chọn yếu; cần thay bằng mật khẩu mạnh. Không thay đổi quyền admin hiện có.
- **Bước tiếp:** xác minh đăng nhập trong môi trường phù hợp và đối chiếu secret với backend cũ qua kênh an toàn.

## 2026-11-29 — Sửa schema auth sang dbo

- **Phạm vi:** người dùng đã tạo hai bảng auth trong `dbo` và chỉ có quyền trên schema đó. Đổi truy vấn service, script SQL và test/integration từ `public` sang `dbo`; không thay đổi schema hoặc dữ liệu trên DB cấu hình.
- **Kiểm tra DB cấu hình:** đọc metadata xác nhận hai bảng và cột cần thiết, quyền SELECT/INSERT/UPDATE và USAGE sequence. `EXPLAIN` cho insert phiên, lookup user, update phiên và upsert hash đạt; không thực thi các câu ghi hoặc đối chiếu dữ liệu thật.
- **Kiểm thử:** typecheck, 6 test và build đạt; kiểm thử auth HTTP, nâng cấp hash và rollback đạt trên PostgreSQL 18 cục bộ riêng mới với các bảng `dbo`. Đây không chứng minh đăng nhập với dữ liệu thực hoặc secret cũ.
- **Giới hạn / tiếp theo:** API đang chạy cần được khởi động lại để nhận code mới. Secret tạo ngẫu nhiên trước đó chưa được đối chiếu với backend cũ; kiểm tra tính tương thích qua cấu hình an toàn trước khi thử tài khoản cũ.

## 2026-11-29 — Hiển thị cổng và log request

- **Phạm vi:** khi khởi chạy in địa chỉ thực tế; log mỗi request gồm method, route đã match, status và thời gian. Route không khớp dùng nhãn chung; không ghi query, header hoặc body.
- **File:** `src/main.ts`, `src/request-logging.ts`, `test/request-logging.test.ts`, README, bảng tiến độ và log.
- **Kiểm tra:** typecheck, 6 test và build đạt; khởi chạy tiến trình thử trên cổng 31589, xác nhận URL và log HTTP, không thấy query thử trong log. Kiểm thử ban đầu đọc log sai encoding PowerShell; sau khi đọc UTF-8 thì đạt. Không kiểm tra DB hoặc auth thật.
- **Bước tiếp:** khởi chạy lại trong terminal bằng `npm run api` để xem log; tiến trình chạy nền cũ không tự nhận code mới.

## 2026-11-29 — Lệnh npm khởi chạy API

- **Phạm vi:** thêm `npm run api`, build rồi chạy Node với `--env-file=.env.local`; biến đã tồn tại trong môi trường được ưu tiên. Không thêm dependency hoặc sửa cấu hình bí mật.
- **Kiểm thử:** chạy lệnh trên cổng thử riêng, kiểm tra HTTP `/health/live`; giữ nguyên tiến trình đang chạy cổng 3000. Đây là liveness, không kiểm tra kết nối DB hoặc auth.
- **Bước tiếp:** chạy `npm run api` sau khi đưa Node/npm vào PATH; tiếp tục hoàn thiện auth và database theo bảng tiến độ.

## 2026-11-29 — OpenAPI và Postman cho AWA Next

- **Phạm vi:** theo đính chính của người dùng, áp dụng cho repo mới `awa-next`, không phải các route của `awa-be`. Thêm metadata Swagger cho health/get-token/check-token/login và script sinh OpenAPI, Postman collection từ ứng dụng NestJS.
- **File:** `src/auth/auth.controller.ts`, `src/health.controller.ts`, `scripts/generate-openapi.cjs`, `docs/api/`, `test/openapi.test.ts`, package/lockfile, README và bảng tiến độ. Bộ chuyển đổi chỉ xử lý những cấu trúc được ghi trong hướng dẫn; cần mở rộng khi API mới dùng input phức tạp.
- **Kiểm tra:** `npm run api:generate`, typecheck, 5 test, build đạt; đối chiếu bốn route thực tế và body/header/token trong collection. Xác thực hai file theo schema chính thức OpenAPI/Postman và sinh lại cho kết quả giống nhau; `npm audit` 0 lỗ hổng sau khi bỏ dependency chuyển đổi kéo theo lỗ hổng cao.
- **Giới hạn:** chưa import thử bằng giao diện Postman hay chạy các request trên database cấu hình; không có tài liệu cho endpoint chưa migrate. Bộ sinh không cấu hình Swagger UI hoặc tự mở route tài liệu trên server; secret và bảng auth vẫn phải cấu hình an toàn như các session trước.
- **Bước tiếp:** khi migrate endpoint tiếp theo, thêm metadata và test contract, tái tạo collection; tiếp tục hoàn thiện auth/DB theo PROGRESS.

## 2026-11-29 — Tạo secret cục bộ

- **Phạm vi:** theo yêu cầu, tạo `LEGACY_AUTH_SECRET` ngẫu nhiên 256 bit trong `.env.local` sau khi xác nhận biến chưa tồn tại; không ghi giá trị vào source hoặc nhật ký.
- **Giới hạn:** giá trị mới chưa được đối chiếu với secret backend cũ, nên không bảo đảm xác thực token cũ hoặc giải mã mật khẩu cũ; chưa kiểm tra login hoặc ghi database. Cần cấu hình secret tương thích qua kênh an toàn nếu dùng tài khoản cũ.
- **Bước tiếp:** xác nhận secret và môi trường phù hợp, rồi kiểm thử auth sau khi chuẩn bị schema được phép.

## 2026-11-29 — Hash mật khẩu Argon2id

- **Phạm vi:** xác thực bằng Argon2id và nâng cấp dần khi login thành công, dùng bảng mới `public.awa_password_hashes` để không phá login của `awa-be` còn dùng mật khẩu mã hóa trong `dbo.userinfo`. Mỗi hash có salt ngẫu nhiên từ thư viện; tham số 19 MiB, 2 vòng, parallelism 1 theo [OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- **Thay đổi:** `src/auth/password.ts`, `auth.service.ts`, `sql/002_password_hashes.sql`, test HTTP và integration, dependency `argon2`; kiểm tra fingerprint có khóa của ciphertext cũ trước khi dùng hash. Nếu hệ cũ đổi mật khẩu, login cũ bị từ chối và mật khẩu mới được kiểm tra/nâng cấp. Ghi hash có điều kiện so byte ciphertext đang lưu; nếu không còn khớp thì từ chối login.
- **Kiểm thử:** typecheck/test/build đạt; PostgreSQL 18 cục bộ riêng, fixture `citext` xác nhận mật khẩu sai không tạo hash, login hợp lệ tạo hash, login lặp, đổi mật khẩu cũ làm hash cũ mất hiệu lực, login mới tạo hash mới. Không ghi vào PostgreSQL trong `.env.local`.
- **Giới hạn:** cột mật khẩu mã hóa cũ vẫn tồn tại, do đó database chưa đạt mục tiêu loại bỏ mật khẩu có thể giải mã; cần cutover, chuyển luồng tạo/đổi mật khẩu và xóa dữ liệu cũ có kiểm soát. Chưa benchmark hoặc giới hạn tốc độ, chưa giải quyết đầy đủ đồng thời giữa hai backend, chưa áp SQL trên DB cấu hình; kiểm thử này không chứng minh an toàn production.
- **Tiếp theo:** xác nhận môi trường và kế hoạch triển khai schema, xử lý tài khoản chưa login và thay đổi mật khẩu, thiết kế cutover, rate limiting, benchmark và test đồng thời trước production.

## 2026-11-29 — Nền tảng PostgreSQL và auth ban đầu

- **Phạm vi:** chuyển `GET /auth/get-token`, `PUT /auth/check-token`, `PUT /user/login`; tạo pool PostgreSQL, kiểm tra secret, JWT HS256 và giải mã mật khẩu tương thích cũ, kiểm tra đơn vị và không ghi credential vào log. ID phiên số theo `awa-be/config/models.js`.
- **Dữ liệu:** database trong `.env.local` nay là PostgreSQL 17.11; chỉ đọc metadata, thấy `dbo.userinfo` và chưa thấy bảng `auth`. `sql/001_auth_sessions.sql` tạo bảng phiên mới, chỉ chạy trên cụm PostgreSQL 18 cục bộ riêng cổng 55433 với fixture phi nhạy cảm; không chạy trên database cấu hình. Phiên cũ thuộc Waterline và chưa được chuyển sang bảng mới.
- **Kiểm thử:** `npm run typecheck`, `npm test` (4 test, gồm contract auth mock), `npm run build`, `npm audit --audit-level=low` (0 lỗ hổng) đạt. `scripts/auth-integration.cjs` với PostgreSQL 18 DB riêng xác nhận HTTP get-token/login, mật khẩu sai, lưu phiên và rollback một giao dịch SQL riêng. Đây không chứng minh transaction ứng dụng hay dữ liệu nguồn; không ghi vào database `.env.local`.
- **Giới hạn:** `LEGACY_AUTH_SECRET` phải được cấu hình an toàn; không có secret thì auth trả 503. Bảng phiên chưa được triển khai lên DB cấu hình. Chưa migrate phiên cũ; token cũ có thể không tương ứng bản ghi phiên mới. Chưa có auth/permission guard toàn hệ thống, rate limiting, thu hồi phiên, kiểm tra hiệu lực `expiredAt` ở login/check-token như các nhánh cũ; không coi sẵn sàng production. `crypto-js` không còn được bảo trì, chỉ dùng tương thích mật khẩu cũ, cần phương án thay thế.
- **Bước tiếp:** thống nhất nơi/điều kiện áp schema phiên và chuyển mật khẩu/phiên; hoàn thiện auth/permission guard, kiểm thử với dữ liệu đại diện và xử lý bảo mật trước triển khai.

## 2026-11-29 — Thiết lập Node, npm và PostgreSQL thử nghiệm

- **Phạm vi:** cài môi trường phát triển riêng trong `awa-next`, không đụng database đang có. Tải Node 24.22.3/npm 11.19.1 từ nodejs.org và đối chiếu SHA-256, cài dependency và tạo `package-lock.json`; thêm `pg` và kiểu TypeScript.
- **Database:** dùng PostgreSQL 18.7 tạo cụm riêng trong `.tools/postgres-data`, chỉ nghe localhost cổng 55432, database `awa_next_dev_test`; cấu hình kết nối riêng nằm trong `.env.local` bị ignore. Khởi động lần đầu trong sandbox bị lỗi restricted token; chạy ngoài sandbox thành công. Không sao chép schema hay dữ liệu hiện có.
- **Kiểm tra:** `npm run typecheck`, `npm test` (3 test), `npm run build`, `npm audit --audit-level=low` (0 lỗ hổng) đạt; chạy HTTP liveness thật trên localhost thành công. `node scripts/db-smoke.cjs` dùng driver pg xác nhận kết nối, ghi/đọc bảng tạm và rollback trên database riêng. Test npm trong sandbox gặp lỗi `uv_os_get_passwd`; chạy ngoài sandbox đạt.
- **Hạn chế:** PostgreSQL mới chưa có schema, routine hoặc dữ liệu nghiệp vụ, chưa kiểm thử auth/login và tích hợp ứng dụng. npm cảnh báo cấu hình `python` của người dùng không được nhận diện và postinstall esbuild chưa được duyệt; test hiện vẫn chạy. Không ghi thông tin kết nối nhạy cảm vào tài liệu.
- **File:** `.gitignore`, `package.json`, `package-lock.json`, `scripts/dev-env.ps1`, `scripts/db-smoke.cjs`, `README.md`, bảng tiến độ và log; file môi trường, runtime và DB được ignore.
- **Tiếp theo:** xây auth/DB, migrate get-token và login, tạo schema thử phù hợp và test hợp đồng/integration trên dữ liệu phi nhạy cảm.

## 2026-11-29 — Bắt đầu chuyển logic tỷ giá

- **Phạm vi:** theo chỉ đạo mới, dùng source `awa-be` làm căn cứ migration, không yêu cầu kiểm tra caller thực tế. Bắt đầu với logic đọc tỷ giá PostgreSQL, chưa mở route thiếu xác thực.
- **Thay đổi:** `src/system/get-rates.ts` bind input vào cùng câu gọi function và chuyển numeric string thành number như nhánh PostgreSQL cũ; thêm `test/get-rates.test.mjs`, nối vào lệnh test. Khác biệt có chủ đích: lỗi DB hoặc kết quả numeric không hợp lệ được báo lỗi thay vì trả false giả thành công. Chưa có adapter DB, auth hay controller.
- **Kiểm tra:** tìm được Node 24.22.1 trong VS Code, chạy `Code.exe --test test/get-rates.test.mjs` với `ELECTRON_RUN_AS_NODE=1`: 2 test mock đạt; có cảnh báo crashpad quyền và cảnh báo module, process exit 0. Kiểm tra bind SQL, null, không có dòng và lỗi DB. Chưa chạy PostgreSQL thật, HTTP, typecheck, build hay toàn bộ test; npm và dependency NestJS chưa sẵn sàng, thử kết nối nodejs.org thất bại.
- **Rủi ro:** chưa đối chiếu signature function, timezone, dữ liệu tỷ giá hay độ chính xác numeric với môi trường đích. Route cũ chưa được migrate hoàn chỉnh; không coi đây là end-to-end.
- **Bước tiếp theo:** cài dependency khi có npm/network được phép; xây auth, adapter PostgreSQL và route tương thích, rồi chạy integration/contract và đối chiếu dữ liệu thử.

## 2026-11-29 — Kiểm kê route, policy và login

- **Phạm vi:** trích xuất route và policy tường minh của `awa-be` commit `5bb825d`, đối chiếu file action/policy; lần theo login và tìm caller trong ba thư mục workspace.
- **Thay đổi:** thêm `scripts/inventory-routes.ps1`, bốn CSV trong `docs/` và `docs/ROUTES_AND_LOGIN.md`; cập nhật P02. Giữ nguyên thay đổi sẵn có và backend cũ.
- **Kiểm tra:** chạy script PowerShell; độc lập đếm regex bằng `rg`: 858 route, 261 policy; 0 key trùng, 0 controller route thiếu, 859 file controller, một file không có route tường minh. Phép so prefix tĩnh tìm 191 route không khớp mẫu policy; không kết luận quyền runtime. Tìm literal route/caller không phát hiện frontend trong workspace.
- **Chưa kiểm thử / rủi ro:** không có Node/npm để khởi động Sails hoặc chạy test; chưa xác minh route tự sinh, áp policy thật, gateway, client ngoài repo, DB hay contract. Login dùng SQL Server, mật khẩu giải mã được và có nhánh log giá trị nhạy cảm ở policy; xem hồ sơ để biết điều kiện và giới hạn.
- **Tiếp theo:** xác minh route/policy bằng runtime an toàn; xác định vị trí client/telemetry phù hợp; test contract login và điều kiện lỗi, hết hạn, phân quyền và database khi có môi trường.

## 2026-11-29 — Khảo sát ban đầu token và đơn vị

- **Mục tiêu / phạm vi:** bắt đầu P02 trong khi Node/npm vẫn không có trong PATH; khảo sát tĩnh ba route tường minh token và đơn vị, không thay đổi backend cũ.
- **Thay đổi:** thêm `docs/INVENTORY_AUTH_DIVISION.md`, cập nhật P02 trong `docs/PROGRESS.md`. Đối chiếu routes, policies, controllers, service, model, blueprint config và tìm test/caller theo route.
- **Kết quả:** ghi các phụ thuộc trực tiếp và điểm chưa xác minh; phát hiện nhánh log giá trị bí mật trong policy cũ và sự khác biệt giữa route cấu hình với comment API. Chưa xác nhận quyền thực tế hoặc danh mục route tự sinh.
- **Kiểm thử / hạn chế:** chỉ đọc source và tìm kiếm tĩnh, không chạy test, server hay database; không có bằng chứng contract frontend, dữ liệu hoặc bảo mật runtime. Các test cùng tên bảng/view không tự động chứng minh endpoint được khảo sát.
- **Bước tiếp theo:** kiểm kê đầy đủ routes/actions và policy; lần theo login, caller và nguồn DB; khi có Node/npm, xác minh skeleton theo P01.

## 2026-11-29 — Kiểm tra môi trường và trạng thái Git

- **Mục tiêu / phạm vi:** tiếp tục ưu tiên xác minh skeleton và đối chiếu tình trạng repository với tài liệu.
- **Đã kiểm tra:** `Get-Command node,npm`, `where.exe node`, `where.exe npm` không tìm thấy runtime; tìm `node.exe` ở các vị trí cài đặt thông thường không có kết quả. `NVM_HOME` được khai báo nhưng đường dẫn không tồn tại. Không sửa môi trường hệ thống.
- **Git:** `git rev-parse --show-toplevel` xác nhận `awa-next` là repository riêng; `git ls-files` xác nhận source và tài liệu đã được theo dõi, commit `aeef52c`. `git status --short --untracked-files=all` chỉ có skill `.agents/skills/awa-next-progress/SKILL.md` chưa theo dõi trước thay đổi tài liệu này. Cập nhật README và PROGRESS để sửa trạng thái cũ; giữ nguyên skill.
- **Chưa kiểm thử / rủi ro:** chưa cài dependency, tạo lockfile, chạy typecheck, test, build, audit hoặc smoke test vì chưa có Node/npm; chưa xác nhận phiên bản package hay khả năng chạy ứng dụng. Không kiểm tra database.
- **Quyết định còn chờ:** môi trường Node/npm phù hợp và việc đưa skill chưa theo dõi vào Git.
- **Bước tiếp theo:** cung cấp Node LTS và npm trong môi trường được phép, sau đó thực hiện các lệnh ở mục ưu tiên của PROGRESS; tiếp tục kiểm kê endpoint khi có thể.

## 2026-11-29 — Khởi tạo kế hoạch và skeleton

- **Mục tiêu:** tạo dự án NestJS + TypeScript mới cùng kế hoạch, bảng tiến độ và cơ chế bàn giao xuyên session.
- **Bối cảnh:** backend cũ ở thư mục cha, có thay đổi chưa commit; tồn tại song song SQL Server/PostgreSQL và migration chưa hoàn tất. Không sửa các thay đổi đó. Người dùng chưa chỉ định đường dẫn nên tạo `awa-next/` trong workspace, không khởi tạo Git riêng.
- **Đã thực hiện:** tạo source ứng dụng tối thiểu với Fastify adapter, endpoint liveness và test HTTP, cấu hình TypeScript/npm; tạo README, hướng dẫn agent, kế hoạch, bảng nghiệp vụ, workflow và log này.
- **Đã kiểm tra:** đọc cấu trúc và tài liệu migration, kiểm tra `git status`, kiểm tra Node/npm trong PATH; tra tài liệu Nest/Node chính thức. Chưa chạy dependency install, build, test, ứng dụng, npm audit hoặc database vì không có `node`/`npm` trong PATH. Phiên bản package khai báo chưa được xác minh qua cài đặt thực tế; chưa có lockfile.
- **Không kết luận:** skeleton chưa được xác thực chạy; endpoint health chỉ là liveness, không phải readiness; chưa có auth hoặc chức năng nghiệp vụ và chưa thể triển khai production.
- **Tiếp theo:** xem `PROGRESS.md` mục Ưu tiên session tiếp theo. Cần xác nhận phạm vi, owner, tải, địa điểm triển khai và identity provider trong quá trình khảo sát.
- **Bổ sung theo yêu cầu:** tham khảo nguồn GitHub của NestJS, OWASP và Node.js Best Practices; viết `CODING_RULES.md` và nối vào `AGENTS.md`. Đây là quy tắc review, chưa cấu hình hoặc chạy lint/CI.
- **Kiểm tra bổ sung:** ba file JSON cấu hình đọc được bằng PowerShell. `.gitignore` của repository cha đang có thay đổi sẵn và ignore `/awa-next`, nên toàn bộ project mới chưa hiển thị trong Git; không sửa thay đổi hiện có, cần chốt cách quản lý version.
