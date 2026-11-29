# Nhật ký session

Ghi mới nhất lên đầu; không ghi credential, token, dữ liệu khách hàng hoặc chi tiết có thể tiết lộ bí mật.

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
