# Bảng tiến độ AWA Next

## Cập nhật 2026-12-06 — Migration API K02

Đã đăng ký 60/62 route K02 trong AWA Next. K020101 có sẵn 6 route. Đợt này hoàn thiện các route của K020110, K020112, K020120, K020125, K020140, K020420, K020425, K021904, K022101 và K027000. K021901 có 5/6 route và K022105 có 4/5. Logic routine của các luồng đã migrate nằm trong code ứng dụng với truy vấn có tham số. OpenAPI và Postman đã được tạo lại.

Hai route đang chờ nguồn để đối chiếu:

- `PUT /k021901/replace` cần bản cấu hình `dmdm` của `dmtk0` để xác minh danh sách bảng/cột tham chiếu và callback `store_gopsd`. Cần thêm định nghĩa `smdm_update_search` để xác minh cập nhật trường tìm kiếm. Dịch vụ cũ có thể báo thành công khi routine trả trạng thái từ chối.
- `PUT /k022105/calculate-allocation` cần phần thân `glctkc_12`, `glctkc_11`, `glctkc_20`, `glctkc_40`, `glctkc_41`, `glctkc_42` và routine lồng `glsd1ap` cùng các phụ thuộc tương ứng. Các định nghĩa wrapper có sẵn chưa đủ để tái tạo việc sinh bút toán kết chuyển.

Đã thử lại truy cập nguồn PostgreSQL ở chế độ chỉ đọc, nhưng kết nối timeout. Bộ test HTTP kiểm tra cả 60 route và xác thực. PostgreSQL giả lập đã xác nhận các luồng được chọn, gồm cấp số, kiểm tra đơn vị, tính lại chứng từ, số dư đầu kỳ, chênh lệch tỷ giá và rollback khi audit lỗi. Cần đối soát sổ trên bộ mẫu nghiệp vụ đã duyệt trước khi nghiệm thu.

## Cập nhật 2026-12-05 — K020110 chuyển logic routine vào code

Đã nối `PUT /k020110/calculate-allocation` trong AWA Next. Route nhận `ma_qs` và `Detail` dạng JSON, cố định `PK2`, kiểm tra quyền sửa menu `02.01.10` và phạm vi đơn vị. Repository chạy staging, thay phân bổ, ghi cặp Nợ/Có, cập nhật số sổ và audit trong một transaction. Hai câu UPDATE cập nhật staging. Phần code dùng lại logic cấp số sổ và audit của AWA Next. Đã bỏ bản DDL thay procedure vì hướng migration là chuyển logic vào code.

TypeScript và integration PostgreSQL 18 trên database synthetic đã đạt. Kiểm thử xác nhận thay bút toán, giữ định danh khi tính lại, chặn đơn vị ngoài quyền và rollback toàn bộ khi audit lỗi. Chưa đối soát dữ liệu nghiệp vụ đầy đủ hoặc đánh giá ghi đồng thời. Bước tiếp theo là đối soát các mẫu đã duyệt và rà soát các route K020110 còn lại trong phạm vi migration.

## Lịch sử 2026-12-05 — Khảo sát K020110 và procedure PostgreSQL

Đã lần theo `PUT /k020110/calculate-allocation` từ route/policy đến controller/service backend cũ và đọc metadata/định nghĩa routine PostgreSQL bằng `.env.local` trong transaction `READ ONLY`. API yêu cầu đăng nhập, nhận `ma_qs` và `Detail` dạng JSON, ép `ma_ct='PK2'`, tạo staging rồi gọi `Glctpbdk-New`; response mong đợi là `successful`.

Database có `dbo."Glctpbdk-New"(IN par_ma_ct citext)` và các routine cùng nhóm `Glctpbdk-Check/Del/Load/Print`. Procedure New đọc relation tạm `t$ctpbdk`, có ý định thay dữ liệu khớp trong `ctpbdk`, ghi hai bút toán đối ứng vào `ct00`, cập nhật diễn giải từ `dmpbdk`, rồi gọi `SetSoct` và `AddDmqssoct`. `ctpbdk` có 46 cột; routine dùng `INSERT ... SELECT *`, vì vậy staging phải có đúng cấu trúc/thứ tự cột và tồn tại trên cùng connection với `CALL`. Hiện chưa có implementation K020110 hay migration SQL tương ứng trong `awa-next`.

**Blocker routine:** thân `Glctpbdk-New` có `UPDATE a AS a`, không chỉ rõ bảng đích. Catalog cho thấy search path là `pg_catalog,dbo,tsqlcompat,public`, không có relation `a` trong các schema và procedure không khai báo search path riêng. Vì vậy CALL nhiều khả năng lỗi tại câu lệnh này; chưa gọi procedure để xác minh runtime. Cần xác định bảng đích dự kiến trước khi sửa hoặc tích hợp routine.

Các điểm khác cần xử lý khi implement: dùng transaction/client duy nhất cho staging, `CALL` và audit; không giữ logic cấp số bằng một query cho mỗi dòng; validate JSON/row fields thực sự; giữ số tiền dạng decimal phù hợp thay vì ép `parseFloat`; lấy actor từ session thay vì request. Legacy controller không gán `user_name` đã xác thực vào params, trong khi service nội suy `option.user_name` vào SQL audit; service và controller đều ghi audit, và kết quả lỗi audit hiện không được xử lý đáng tin cậy. Nếu bảng đích dự kiến của `UPDATE a` là `ct00`, câu lệnh này cũng không lọc `ma_ct`; procedure lấy năm/kỳ từ một dòng staging duy nhất và chỉ giữ 3 ký tự cuối của sequence. Cần xác nhận nghiệp vụ, không tự đoán.

Chỉ đọc catalog/routine definition qua `.env.local`; không đọc hàng nghiệp vụ, không gọi procedure, không ghi DB. Theo chỉ đạo hiện tại không tìm SQL Server source hay expected results để xác minh parity.

## Trạng thái fixture K020125 và khảo sát trước

Đã chuẩn bị `test/k020125-calculate-postgres.fixture.mjs`: PostgreSQL synthetic stubs kiểm tra transaction/cursor của repository, không xác minh nghiệp vụ tính toán. Script chỉ chấp nhận `127.0.0.1:55434`, database `awa_k020125_synthetic_test_20261205`, role `awa_k020125_test` và bộ env test riêng; yêu cầu database trống, không tạo/xóa database và không tự cleanup schema sau khi chạy. Chỉ kiểm tra cú pháp và fail-closed khi thiếu credentials; DB chưa được provision nên fixture chưa chạy.

Hai agent khảo sát trước đó không khởi chạy do runtime báo model không hỗ trợ; K020110 nay đã được khảo sát trực tiếp như mục trên. Việc tìm SQL Server source/expected result được bỏ qua theo chỉ đạo người dùng.

## Cập nhật 2026-12-05 — Ưu tiên migrate API và procedure

Đã thêm `PUT /k020125/calculate` vào AWA Next: dùng token, kiểm tra quyền `r_edit` menu `02.01.25` theo quyết định người dùng; giữ `nam2`/`tk1` bắt buộc, `tk2` tùy chọn, ép `type='KH'` và response thành công `successful`. Ba PostgreSQL procedures `glsdkc`, `insdkc`, `updateuserlog2` chạy trong một transaction; điều kiện `gia_ton <> 3` là hằng số, không nhận SQL từ client; đóng cursor và reset trạng thái session trước commit. Kết quả lỗi DB hiện đi theo 503 của DatabaseService thay vì bị legacy nuốt thành `ACTION004`; input năm không hợp lệ bị từ chối thay vì fallback về năm 0.

Typecheck, build/OpenAPI và test Node 24 đạt; full suite 36/36. Chỉ kiểm tra catalog/helper bằng kết nối `.env.local` read-only; không gọi procedure tính toán hoặc đọc/ghi dữ liệu nghiệp vụ. Đây mới là wrapper tới PostgreSQL procedures sẵn có, không phải đối chiếu/migrate lại thân procedure từ SQL Server: định nghĩa SQL Server gốc và kết quả nghiệp vụ đại diện chưa có. Không coi luồng đã nghiệm thu.

Ngày 05/12: K020101 kiểm tra quyền menu `02.01.01` theo read/add/edit/delete; theo quyết định người dùng, người có quyền đọc hoặc ghi được thao tác mọi đơn vị. HTTP PostgreSQL riêng kiểm tra quyền và rollback đạt. Cảnh báo hai API quản trị user awa-be chỉ kiểm tra đăng nhập; code repository dùng SQL Server, nên chỉ ảnh hưởng PG nếu có đồng bộ hoặc triển khai khác. Cần xác minh và sửa/cô lập trước production. Test hai phiên tái hiện trùng số PH11 và ID CTTT30; người dùng đã cho phép nghiên cứu và thử cơ chế bảo vệ trên DB riêng. So sánh nhánh thuế ;4 và công nợ ;20 với procedure sao chép đạt trong fixture có shim, chưa đối chiếu toàn bộ dữ liệu đại diện.

Thử khóa 05/12: advisory lock chung ngăn hai race giữa writer K020101 tuân thủ trên DB thử, nhưng tăng đáng kể thời gian chờ khi tải đồng thời và không chặn writer khác. Inventory source tìm thấy các writer PH11 ở `voucher-write-workflow.ts`, `voucher-identity.ts`, `voucher-persistence.ts`, `delete-pk1-voucher.ts`, `archive-voucher-source.ts`; CTTT30 ở `post-pk1-cttt30.ts`, `delete-voucher-reporting.ts` và workflow xóa. Helper timeout tùy chọn đã có test unit, nhưng không writer nào được nối khóa; fixture PostgreSQL mới chưa chạy vì server yêu cầu SCRAM credential. Chưa kiểm kê được routine/writer ngoài repository hoặc SQL động bên ngoài. Chưa bật mặc định; `CTTT30.stt_rec` hiện có nhóm trùng trong aggregate DB cấu hình và nhiều routine cùng ghi bảng, nên chưa thể mặc định unique toàn bảng hoặc tuyên bố đã bảo vệ mọi writer.

Thử khóa hẹp theo số + khóa cấp mã trên DB riêng đã giảm chờ so với khóa toàn workflow trong benchmark tổng hợp, nhưng vẫn có tranh chấp, chỉ bảo vệ writer tuân thủ và chưa bao phủ mọi race; chưa nối workflow. Người dùng xác nhận sau cutover chỉ `awa-next` ghi; code inventory hiện có không thay thế việc xác minh mọi routine/trigger ở database và không chứng minh khóa đã bảo vệ toàn bộ writer.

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

Quy tắc bàn giao: sau mỗi request phải báo cáo kết quả, kiểm chứng, giới hạn/chặn và 1–3 việc tiếp theo; chi tiết áp dụng trong [AGENTS.md](../AGENTS.md) và [WORKFLOW.md](WORKFLOW.md).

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
| P01 | Khởi tạo NestJS | Đang làm | Node 24.22.3/npm 11.19.1 cài cục bộ, có lockfile; `npm run api` build và nạp `.env.local`; typecheck, build và test đạt trên Node 24. Nền tảng đã có auth và một số API; chưa hoàn tất cấu hình production, CI hay nghiệm thu vận hành. |
| P02 | Kiểm kê API, caller, schema và procedure | Đang làm | Đã lập [danh mục route/policy tĩnh và hồ sơ login](ROUTES_AND_LOGIN.md): 858 route tường minh, 261 mapping. Chưa xác minh route/policy runtime, caller ngoài workspace, schema/procedure hay contract DB. |
| P03 | Kiến trúc, hợp đồng API và quy tắc dữ liệu | Đang làm | Có [định hướng kiến trúc và ranh giới module](MASTER_PLAN.md#3-kien-truc-dich-du-kien), catalog được nhóm theo tính năng và OpenAPI 75 route; còn cần chốt contract, precision/decimal và cơ chế chuyển đổi. |
| P04 | Nền tảng bảo mật, cấu hình, logging và DB | Đang làm | Guard kiểm tra JWT, phiên và trạng thái user; logout theo phiên, check-token và readiness PostgreSQL. Theo xác nhận DB test/staging, migration nullable `user_id` + index đã áp dụng trong transaction và xác minh sau commit; không đọc/sửa hàng nghiệp vụ. Service thu hồi phiên nội bộ không có API/caller; người dùng xác nhận chưa cần API. Hết hạn được từ chối logic, chưa có job xóa hàng hết hạn. Chưa có phân quyền đầy đủ hay review bảo mật. |
| P05 | Kiểm thử, CI, quan sát và môi trường | Đang làm | PostgreSQL 18.7 thử nghiệm riêng tại localhost; kiểm tra kết nối, bảng tạm và rollback đạt. Chưa có schema/routine nghiệp vụ, CI hay đối chiếu dữ liệu. |
| P06 | Pilot một luồng end-to-end | Đang làm | `PUT /system/get-rates` đã nối guard/HTTP/DB; test mock và PostgreSQL cục bộ với function giả đạt, EXPLAIN function DB cấu hình đạt. Chưa đối chiếu tỷ giá hoặc function thật trên dữ liệu đại diện. |
| P07 | Danh mục và hệ thống | Đang làm | [Kiểm kê dropdown](DROPDOWN_INVENTORY.md): 65/65 route tường minh đã nối. Các dropdown có `limit` mặc định 50/tối đa 100, offset tối đa 100000, search bind, projection response và cache 30 giây; `GET /k010600/currency` cũng áp dụng. Build/typecheck và 29 test đạt trên Node 24; chưa đối chiếu allowlist với schema/frontend hoặc kiểm thử DB/tải thực. Theo quyết định hiện tại, login vẫn cho xem mọi đơn vị; `ma_dvcs` do client gửi chỉ là filter, không phải authorization. |
| P08 | Người dùng và quyền | Đang làm | Login nâng cấp dần mật khẩu sang Argon2id trong bảng riêng, có test mock và PostgreSQL cục bộ; cột mã hóa cũ vẫn tồn tại. Người dùng đã tạo hai bảng trong `dbo`; chưa kiểm thử ghi/auth thật trên DB cấu hình. |
| P09 | Chứng từ/kế toán/tài chính | Đang làm | K02 đăng ký 60/62 route. Đã chạy xác thực qua HTTP và kiểm tra các luồng ghi được chọn trên PostgreSQL giả lập. Hai route K021901 replace và K022105 calculate-allocation chờ routine/cấu hình nguồn. Đối soát nghiệp vụ và concurrency còn trước nghiệm thu. |
| P10 | Mua/bán/công nợ/thuế | Chưa làm | Phân loại nghiệp vụ mới là giả thuyết, cần xác nhận. |
| P11 | Kho, giá vốn, tài sản, công cụ | Chưa làm | Cần dữ liệu chuẩn và quy tắc đồng thời. |
| P12 | Báo cáo, xuất file, batch | Chưa làm | Chưa chọn cơ chế job, chưa so sánh báo cáo cũ. |
| P13 | Hiệu năng, bảo mật, UAT, cutover | Chưa làm | Chưa có mục tiêu tải, môi trường hoặc kết quả nghiệm thu. |
| P14 | Vận hành sau chuyển đổi | Chưa làm | Chưa có runbook, SLO, backup/restore được kiểm chứng. |

## Ưu tiên session tiếp theo

1. Lấy định nghĩa các routine lồng K022105 và cấu hình đổi mã K021901 từ nguồn chỉ đọc khi kết nối hoạt động.
2. Chuyển logic hai route còn thiếu sang code AWA Next và kiểm thử commit, rollback, cùng phạm vi đơn vị.
3. Đối soát đầu ra của các luồng ghi K02 trên bộ mẫu nghiệp vụ đã duyệt.

## Chặn / quyết định mở

- `.env.local` trỏ tới PostgreSQL 17.11; người dùng xác nhận đây là DB test/staging và cho phép áp migration. `sql/003_auth_session_user_id.sql` đã chạy trong transaction, thêm cột `user_id` nullable và index; truy vấn chỉ đọc sau commit xác nhận schema. Không đọc hoặc sửa hàng nghiệp vụ. PostgreSQL 18 cục bộ riêng và fixture lock ở cổng 55433 là các target khác.
- `LEGACY_AUTH_SECRET` trong `.env.local` khác giá trị khai báo trong `awa-be/config/local.js`; chưa xác định cấu hình backend cũ thực sự đang chạy. Chưa thể khẳng định tương thích giải mã mật khẩu hoặc xác minh token cũ.
- Quyền DELETE trên bảng phiên đã được xác nhận qua metadata; chưa thử logout ghi hoặc luồng login với DB thật. Phiên cũ không backfill `user_id`; phiên hết hạn bị từ chối nhưng hàng DB không tự xóa. Chưa kiểm thử đồng thời logout với request đang chạy. Nếu tài khoản được mở khóa hoặc đổi lại tên cũ trước khi phiên hết hạn, token cũ có thể hoạt động lại.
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
