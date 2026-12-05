# Bảng tiến độ AWA Next

Ngày 05/12: K020101 kiểm tra quyền menu `02.01.01` theo read/add/edit/delete; theo quyết định người dùng, người có quyền đọc hoặc ghi được thao tác mọi đơn vị. HTTP PostgreSQL riêng kiểm tra quyền và rollback đạt. Cảnh báo hai API quản trị user awa-be chỉ kiểm tra đăng nhập; code repository dùng SQL Server, nên chỉ ảnh hưởng PG nếu có đồng bộ hoặc triển khai khác. Cần xác minh và sửa/cô lập trước production. Test hai phiên tái hiện trùng số PH11 và ID CTTT30; người dùng đã cho phép nghiên cứu và thử cơ chế bảo vệ trên DB riêng. So sánh nhánh thuế ;4 và công nợ ;20 với procedure sao chép đạt trong fixture có shim, chưa đối chiếu toàn bộ dữ liệu đại diện.

Thử khóa 05/12: advisory lock chung ngăn hai race giữa writer K020101 tuân thủ trên DB thử, nhưng tăng đáng kể thời gian chờ khi tải đồng thời và không chặn writer khác. Chưa bật mặc định; `CTTT30.stt_rec` hiện có nhóm trùng trong aggregate DB cấu hình và nhiều routine cùng ghi bảng, nên chưa thể mặc định unique toàn bảng. Cần xác định nguồn ghi/invariant và thiết kế/test giải pháp bao phủ mọi writer trước production.

Thử khóa hẹp theo số + khóa cấp mã trên DB riêng đã giảm chờ so với khóa toàn workflow trong benchmark tổng hợp, nhưng vẫn có tranh chấp, chỉ bảo vệ writer tuân thủ và chưa bao phủ mọi race; chưa nối workflow. Người dùng xác nhận sau cutover chỉ `awa-next` ghi; cần kiểm kê các module `awa-next` cùng ghi bảng, thử cơ chế timeout và bảo vệ toàn bộ writer trước khi áp dụng.

Ngày 04/12, tối ưu K020101: kiểm tra trùng hóa đơn và ghi CT11/CT11GT theo lô, với fallback ghi từng dòng khi metadata trigger/schema chưa được xác minh. Typecheck, build, 24 test và các fixture PostgreSQL riêng đạt. Benchmark local 1.000+1.000 dòng: 3.003 → 26 query, trung vị 1.014,15 → 110,98 ms; không gồm post/commit, chưa đại diện production. Còn đối chiếu routine/dữ liệu đại diện, quyền chức năng/đơn vị và đồng thời trước nghiệm thu.

Ngày 04/12, tiếp tục: đã nối đủ sáu route `k020101` gồm đọc, thêm, sửa, xóa; controller dùng token/phiên như policy cũ, actor từ server. Build, 24 unit test và fixture PostgreSQL riêng cho HTTP, hạch toán, trường số động, commit/rollback đạt. Chưa đối chiếu toàn bộ routine/translator hoặc dữ liệu đại diện; chưa có quyền theo chức năng/đơn vị, chưa xử lý đồng thời, không coi đã nghiệm thu production. Cần UAT và đối soát số dư, thuế và sổ sách.

Ngày 04/12: sửa lỗi kiểu cột số động khi ghi CT00, bổ sung chuẩn hóa đầu vào và từ chối option trùng. Build, typecheck, 23 unit test và fixture PostgreSQL cho ghi/xóa PK1 đạt; workflow chưa được nối HTTP, chưa đối chiếu toàn bộ routine và dữ liệu đại diện.

K020101: đã nối ba API đọc `master`, `detail`, `get`, chuyển nhánh đọc PK1 của `LoadVoucher` sang truy vấn tham số. Test HTTP/PostgreSQL riêng đạt; chưa đối chiếu procedure thật hoặc dữ liệu đại diện. Numeric chuyển sang number theo contract cũ, có rủi ro mất precision. Chưa triển khai thêm/sửa/xóa và hạch toán; xem [khảo sát luồng ghi](K020101_WRITE_ANALYSIS.md).

Ngày 03/12: đã chuẩn bị các helper ghi master/chi tiết, cấp mã, kiểm tra liên kết thanh toán, tạo một phần dòng hạch toán, đảo số dư và sao lưu/xóa bảng PK1. Các helper chưa được nối API ghi; còn đánh số quyển, các nhánh hạch toán và phụ thuộc cần chuyển, đối chiếu toàn routine và kiểm thử chung. Các fixture riêng đạt; chưa xác minh trên dữ liệu đại diện, chưa giải quyết đồng thời.

Tiếp tục 03/12: đã tách cập nhật số quyển, ghi `cthhd`, cộng số dư, kiểm tra kỳ khóa, các nhánh CTGT30/CTTT20/CTTT30 và metadata post. `SetSoct` mới sửa ba tình huống lỗi kiểu của procedure PostgreSQL gốc. Cần hoàn thiện staging và kiểm thử toàn bộ transaction; chú ý CTTT30 có nguy cơ mã trùng và thứ tự không xác định. Chưa nối API ghi.

Tiếp tục ghép workflow 03/12: đã sửa cấp mã CTTT30 nhiều dòng để không trùng trong một lần ghi, kiểm tra va chạm/tràn; chưa kiểm tra đồng thời. Có workflow nội bộ thêm/sửa/xóa với transaction và audit; kiểm tra ngày chứng từ gốc khi sửa/xóa. Chưa nối API hoặc đối chiếu toàn procedure và dữ liệu đại diện.

Kiểm tra 2026-12-02: bảy procedure trực tiếp còn lại trong phạm vi API đã chuyển không còn được gọi từ `src`; logic được nối vào code, gồm cả hai luồng đổi mã. Typecheck, build, 20 test và 10 integration script với database fixture riêng đạt. Mã cũ/mới bằng nhau theo `citext` nay trả HTTP 400 để tránh tự xóa bản ghi. Search đổi mã vẫn dùng `dbo.split`, `sys`/`tsqlcompat` metadata và phụ thuộc thứ tự không được đảm bảo của routine gốc; callback động và cấu hình không hỗ trợ bị từ chối và rollback. Chưa đối chiếu toàn bộ tác dụng phụ với routine thật trên dữ liệu đại diện, đặc biệt đổi mã và nhánh kế toán TT133/TT200/QD48; chưa nghiệm thu production. Xem [rà soát routine](ROUTINE_MIGRATION.md) và `SESSION_LOG.md`.

Kiểm tra lại 2026-12-01: branch `master` tại `bf5ce41`; typecheck và build đạt với Node cục bộ. `npm test` bị lỗi `uv_os_get_passwd` trong sandbox, sau đó chạy ngoài sandbox đạt 16 test. Xem `SESSION_LOG.md`.

Trạng thái 01/12 trước đợt tiếp tục: đã chuyển nhánh loại 3 của `smusernk`, `getrates`, sáu nhánh `dmdtpbck` cùng `inlist2`, và nhánh mặc định của `getoptions`.

Cập nhật: 2026-12-05 (Asia/Bangkok). Đây là nguồn trạng thái chính; chi tiết từng lần làm ở [SESSION_LOG.md](SESSION_LOG.md). Tỷ lệ theo số đầu việc không đại diện tỷ lệ chức năng hoàn thành. Không có lịch cam kết hoặc nhân sự được xác nhận.

Tiền tệ `k012050`: đã nối xem, thêm, sửa và xóa với PostgreSQL; thêm tạo tỷ giá mặc định, xóa kiểm tra phụ thuộc và audit trong transaction. Test HTTP và rollback đạt trên PostgreSQL riêng với procedure giả lập; chưa kiểm thử procedure thật, đồng thời hoặc dữ liệu đại diện. Cần xử lý kiểm tra trùng đồng thời trước production.

Đơn vị `k012051`: đã nối xem, thêm, sửa, xóa, tìm kiếm và đổi mã với PostgreSQL; xóa kiểm tra phụ thuộc và audit trong transaction. PostgreSQL riêng kiểm thử CRUD, đổi mã và rollback với procedure giả lập; chưa kiểm thử procedure thật hay đồng thời. Procedure đổi mã có thể ảnh hưởng nhiều bảng, cần kiểm thử trên môi trường được phép trước khi sử dụng.

Tỷ giá `k010600`: đã nối danh sách, xem, thêm, sửa và xóa theo mã tiền tệ/ngày. Test PostgreSQL riêng kiểm tra số thập phân khi ghi, mã trùng và rollback khi nhiều dòng bị tác động. Chưa đối chiếu múi giờ, độ chính xác dữ liệu đọc và nghiệp vụ trên dữ liệu đại diện; kiểm tra trùng đồng thời chưa được tuần tự hóa.

Hệ thống: đã nối GET/PUT năm tài chính `k010115`, kỳ mở sổ `k010117` và bốn API đọc tham số, biến, điều khiển và mẫu chứng từ `/system`. PostgreSQL riêng kiểm tra HTTP, cập nhật và rollback khi trùng mã; chưa nghiệm thu dữ liệu thực, quy tắc kỳ/năm, múi giờ hoặc phân quyền chức năng.

Postman collection được sinh tự động theo nhóm route: `dropdown`, `system` và hai cấp domain/chức năng như `K01 > K012050`; test kiểm tra thư mục và độ bao phủ endpoint.

K01: đã nối đủ 51 route tường minh trong `awa-be/config/routes.js`, gồm quyển chứng từ, thiết lập chứng từ, khóa dữ liệu, mã giao dịch, phương pháp tính giá/đánh giá, tham số và lịch sử. Test HTTP/PostgreSQL riêng dùng fixture routine, chưa nghiệm thu routine thật và dữ liệu đại diện. Nhánh chi tiết tham số `K010149` loại `DM` hiện trả 503: cấu hình tham chiếu nguồn kiểu tên bảng, chưa xác định được hợp đồng datasource và routine PostgreSQL tương ứng; không coi toàn bộ hành vi K01 là hoàn thành.

Quyết định: tạm hoãn nhánh `DM` theo yêu cầu người dùng. Khi xử lý lại cần xác định cột mã/tên, điều kiện lọc và thứ tự của từng nguồn `inputmask`, sau đó triển khai và kiểm thử datasource tương ứng.

| ID | Hạng mục | Trạng thái | Bằng chứng / phần còn thiếu |
|---|---|---|---|
| P00 | Xác lập mục tiêu, ranh giới, kế hoạch và bàn giao | Đang làm | Đã tạo bộ tài liệu và sửa đường dẫn đến backend cũ; cần chủ sản phẩm xác nhận phạm vi và thứ tự nghiệp vụ. |
| P01 | Khởi tạo NestJS | Đang làm | Node 24.22.3/npm 11.19.1 cài cục bộ, có lockfile; `npm run api` build và nạp `.env.local`; typecheck, test, build, audit và HTTP liveness đạt. Chưa có auth hay API nghiệp vụ hoàn chỉnh. |
| P02 | Kiểm kê API, caller, schema và procedure | Đang làm | Đã lập [danh mục route/policy tĩnh và hồ sơ login](ROUTES_AND_LOGIN.md): 858 route tường minh, 261 mapping. Chưa xác minh route/policy runtime, caller ngoài workspace, schema/procedure hay contract DB. |
| P03 | Kiến trúc, hợp đồng API và quy tắc dữ liệu | Đang làm | Có [định hướng module và giảm lặp](ARCHITECTURE_MIGRATION.md), catalog được nhóm theo tính năng và OpenAPI 75 route; còn cần tách các nhóm dropdown lớn, decimal và cơ chế chuyển đổi. |
| P04 | Nền tảng bảo mật, cấu hình, logging và DB | Đang làm | Guard kiểm tra JWT, phiên và trạng thái user; logout theo phiên, check-token và readiness PostgreSQL; test mock và PostgreSQL thử riêng đạt. Chưa có thu hồi theo user, phân quyền đầy đủ hay review bảo mật. |
| P05 | Kiểm thử, CI, quan sát và môi trường | Đang làm | PostgreSQL 18.7 thử nghiệm riêng tại localhost; kiểm tra kết nối, bảng tạm và rollback đạt. Chưa có schema/routine nghiệp vụ, CI hay đối chiếu dữ liệu. |
| P06 | Pilot một luồng end-to-end | Đang làm | `PUT /system/get-rates` đã nối guard/HTTP/DB; test mock và PostgreSQL cục bộ với function giả đạt, EXPLAIN function DB cấu hình đạt. Chưa đối chiếu tỷ giá hoặc function thật trên dữ liệu đại diện. |
| P07 | Danh mục và hệ thống | Đang làm | [Kiểm kê dropdown](DROPDOWN_INVENTORY.md): 65/65 route tường minh đã nối. Các dropdown có `limit` mặc định 50/tối đa 100, offset tối đa 100000, search bind, projection response và cache 30 giây; `GET /k010600/currency` cũng áp dụng. Build/typecheck và 29 test đạt trên Node 24; chưa đối chiếu allowlist với schema/frontend hoặc kiểm thử DB/tải thực. Theo quyết định hiện tại, login vẫn cho xem mọi đơn vị; `ma_dvcs` do client gửi chỉ là filter, không phải authorization. |
| P08 | Người dùng và quyền | Đang làm | Login nâng cấp dần mật khẩu sang Argon2id trong bảng riêng, có test mock và PostgreSQL cục bộ; cột mã hóa cũ vẫn tồn tại. Người dùng đã tạo hai bảng trong `dbo`; chưa kiểm thử ghi/auth thật trên DB cấu hình. |
| P09 | Chứng từ/kế toán/tài chính | Đang làm | K020101 có ba API đọc và các helper ghi/hạch toán từng phần; API thêm/sửa/xóa chưa triển khai hoàn chỉnh hoặc nghiệm thu. |
| P10 | Mua/bán/công nợ/thuế | Chưa làm | Phân loại nghiệp vụ mới là giả thuyết, cần xác nhận. |
| P11 | Kho, giá vốn, tài sản, công cụ | Chưa làm | Cần dữ liệu chuẩn và quy tắc đồng thời. |
| P12 | Báo cáo, xuất file, batch | Chưa làm | Chưa chọn cơ chế job, chưa so sánh báo cáo cũ. |
| P13 | Hiệu năng, bảo mật, UAT, cutover | Chưa làm | Chưa có mục tiêu tải, môi trường hoặc kết quả nghiệm thu. |
| P14 | Vận hành sau chuyển đổi | Chưa làm | Chưa có runbook, SLO, backup/restore được kiểm chứng. |

## Ưu tiên session tiếp theo

1. Xác định tiến trình đang nghe cổng 3000 trước khi khởi động lại API để dùng schema `dbo`; xác nhận secret và môi trường trước khi kiểm thử auth thật hoặc mở cho client.
2. Thiết kế thu hồi theo user và phân quyền theo chức năng/đơn vị; kiểm thử an toàn trước khi áp dụng schema mới.
3. Tiếp tục migrate từng lát cắt; đánh giá lại phạm vi xem tất cả đơn vị trước production.

## Chặn / quyết định mở

- `.env.local` trỏ tới PostgreSQL 17.11; người dùng đã tạo bảng phiên/hash trong `dbo`. Đã kiểm tra metadata, quyền và `EXPLAIN`; đã cập nhật tài khoản quản trị theo xác nhận, chưa đối chiếu dữ liệu nghiệp vụ. PostgreSQL 18 cục bộ riêng dùng cho kiểm thử ghi tự động.
- `LEGACY_AUTH_SECRET` trong `.env.local` khác giá trị khai báo trong `awa-be/config/local.js`; chưa xác định cấu hình backend cũ thực sự đang chạy. Chưa thể khẳng định tương thích giải mã mật khẩu hoặc xác minh token cũ.
- Quyền DELETE trên bảng phiên đã được xác nhận qua metadata cho tài khoản DB cấu hình; chưa thử logout ghi trên DB đó. Phiên không gắn user trong DB nên chưa thu hồi hàng loạt theo user; chưa kiểm thử đồng thời logout với request đang chạy. Nếu tài khoản được mở khóa hoặc đổi lại tên cũ trước khi phiên hết hạn, token cũ có thể hoạt động lại.
- Dropdown đã giới hạn trang và cột trả về; cache chỉ in-memory theo process, allowlist field chưa được xác minh với schema/client, và quyền hiện vẫn cho user đăng nhập xem mọi đơn vị theo quyết định tạm thời. Chưa có test DB/tải thực hoặc authorization theo role/đơn vị; không mở production trước khi xác nhận các điểm này. Numeric chuyển sang JS number ở các service liên quan vẫn chưa có đảm bảo precision.
- Theo chỉ đạo người dùng, dropdown `get-dmnhomcc` bỏ qua `loai_nh` vì cột không tồn tại trong bảng cấu hình; kết quả không được lọc theo loại, cần tính đến phạm vi dữ liệu khi sử dụng.
- Theo chỉ đạo mới, dropdown không giới hạn kết quả theo đơn vị được gán hoặc admin; filter `ma_dvcs` do client truyền vẫn được áp dụng khi route hỗ trợ. Có thể trả dữ liệu nhiều đơn vị; hai procedure chỉ được kiểm thử bằng fixture giả. Xem [quyết định phạm vi](DROPDOWN_SCOPE.md).
- Đã cập nhật tài khoản quản trị hiện có và hash theo xác nhận của người dùng; chưa thử login thực tế, mật khẩu được chọn yếu và secret có thể không tương thích với backend cũ.
- Người dùng quyết định **tạm thời cho người đã đăng nhập xem tất cả đơn vị** qua danh mục đơn vị. Chưa lọc theo đơn vị được gán; cần rà lại quyền và phạm vi dữ liệu trước production.
- npm báo cấu hình `python` không được nhận diện và script cài đặt esbuild/argon2 chưa được duyệt, dù native binding và test hiện đạt. `crypto-js` đã ngừng bảo trì và vẫn cần để đọc mật khẩu cũ; hash bổ sung không xóa bản mã có thể giải mã. Cần kế hoạch cutover, đặt lại/nâng cấp mật khẩu còn lại, rate limiting và benchmark Argon2id trước production.
- Chưa xác định phạm vi sản phẩm, frontend/client ngoài repo, chủ nghiệp vụ, deadline, ngân sách, tải mục tiêu, mô hình triển khai và identity provider.
- Migration PostgreSQL cũ dở dang; tài liệu cũ ghi tạm hoãn xử lý race condition/constraint/locking. Chưa xem đây là đạt chuẩn production.
- `v_dmtd`, `v_dmtd2`, `v_dmtd3` thiếu filter đơn vị theo ghi chú schema; cần xác nhận phạm vi dữ liệu và phân quyền.
- `awa-next` có repository Git riêng; giữ nguyên thay đổi đã staged và chưa staged của workspace.
