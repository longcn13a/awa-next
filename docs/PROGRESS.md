# Bảng tiến độ AWA Next

## Cập nhật 2026-12-19 — Apply K030124 tạm dừng tại task 2.5

`migrate-k03-api` giữ nguyên **7/24 tasks**. Đã lần theo `PUT /k030124/update` qua route/policy, controller và `k03.spService.Cakusdkc`: yêu cầu `year2`, `tk`, `ma_dvcs`; kiểm tra `year2` là số; gọi routine rồi mới gọi audit `UpdateUserLog2`. Chưa có implementation hoặc thay đổi checkbox task.

Đã đọc system catalogs và definitions trên PostgreSQL 18.7 trong `BEGIN READ ONLY`/`ROLLBACK`, chỉ đọc routine/view/schema metadata; không đọc hàng nghiệp vụ, gọi routine hay ghi DB. Xác nhận `Cakusdkc` gọi `getsdku_dvcs`, tổng hợp số dư năm trước từ `v_cdku` hoặc `v_cdku11`, cộng phát sinh `v_ct00`, rồi xóa/chèn `cdku`. `cdku.stt_rec` là `NOT NULL`, không default, có sequence `dbo.cdku_stt_rec_seq`.

Blocker/decisions: routine tham chiếu `dbo.v_cdku11` nhưng view không tồn tại; bảng `cdku11` có các cột helper cần, nhưng chưa xác nhận thay view bằng bảng có tương đương. Routine ghi `user_id=1`; cần quyết định có thay bằng actor xác thực hay không. Có lỗi phạm vi đã xác minh: `ma_dvcs` không rỗng làm mất lọc tài khoản prefix ở bước tính nhưng bước xóa vẫn lọc cả prefix và đơn vị; theo quyết định đã ghi, migration sẽ áp dụng cả hai filter. Không sao chép lỗi routine/audit: routine errors bị đổi thành generic failure; audit errors trả `false` nhưng bị bỏ qua và có thể báo thành công, ngoài transaction dữ liệu.

**Bước tiếp:** chốt cách xử lý view `v_cdku11` bị thiếu và nguồn `user_id` trước implementation; sau đó kiểm thử K030124. Không chạy DB integration hoặc ghi `csfa`.

## Cập nhật 2026-12-19 — Hoàn tất migration unit/HTTP K030416, 7/24 tasks

OpenSpec `migrate-k03-api` đạt **7/24 tasks**. K030416 đã có đủ sáu route `add`, `get`, `search`, `update`, `delete`, `replace`; các thao tác ghi dùng actor đã xác thực, SQL bind, transaction và audit cùng transaction. Search dùng allowlist cho projection/sort. Delete kiểm tra tham chiếu theo metadata; replace chuyển mã theo danh sách bảng được cấu hình, cập nhật search và giữ lựa chọn merge legacy khi mã đích đã tồn tại. Mã cũ/mới tương đương bị từ chối theo guard hiện có.

OpenAPI/Postman đã sinh lại; unit/HTTP, route và API artifact tests đạt 15/15. Typecheck và build TypeScript trực tiếp với Node 24.22.3 đạt; generator trực tiếp đạt; `openspec validate --all --strict --json` hợp lệ 3/3 changes. `npm.cmd run api:generate` vẫn crash `0xC0000005` ở tiến trình npm-script, dù hai bước build và generation chạy riêng thành công.

Chưa chạy PostgreSQL integration, không ghi `csfa`, và không coi mock/unit tests là đối soát hoặc nghiệm thu nghiệp vụ. Task tích hợp tổng hợp 6.1 vẫn được để sau khi migrate đủ K03. **Bước tiếp:** đánh giá K030124 theo blocker contract/routine đã ghi; không suy đoán behavior còn thiếu.

## Cập nhật 2026-12-19 — Tiến độ K03 sau chốt duplicate K030625

OpenSpec `migrate-k03-api` (schema `spec-driven`) hiện **5/24 tasks**. K030120 (2.4) và K030625 (2.6) đã có 5 route, đăng ký trong `AppModule`, tests HTTP/repository và OpenAPI/Postman. K030625 có migration SQL thủ công theo khóa `(ma_nt, nam, ky)`: NULL xem như bằng nhau, giữ dòng có `stt_rec` thấp nhất; nếu đồng hạng thấp nhất thì rollback. Migration chưa được áp dụng lên database. K030419 có code cho add/get/search/update nhưng thiếu delete; K030124 vẫn bị chặn do thiếu contract/routine evidence.

Metadata PostgreSQL chỉ-đọc trong `csfa.dbo` xác nhận `cdku.stt_rec` và `dmtgntcl.stt_rec` là `integer NOT NULL`, gắn với sequence riêng; không có default expression. `v_cdku` có `stt_rec`; `v_dmtgntcl` không có `stt_rec`/`status`, nhưng có `ten_nt`/`ten_nt2`. Không thấy FK tham chiếu hoặc unique constraint trên hai bảng trong catalog. Không đọc bảng nghiệp vụ, gọi routine hay ghi DB. K030120 duplicate check dùng transaction nhưng không thêm locking/constraint; race giữa writers vẫn chưa giải quyết theo hướng dẫn dự án.

**Kiểm thử:** Node 24.16.0, targeted K030625/route tests đạt 5/5; `test/openapi.test.ts` đạt 1/1; `npm.cmd run typecheck` đạt; build trực tiếp bằng `tsc -p tsconfig.build.json` và generator trực tiếp `node scripts/generate-openapi.cjs` đều exit 0; `openspec validate --all --strict --json` hợp lệ 3/3 changes. `npm.cmd run api:generate` crash với `0xC0000005` sau khi in bước build; đã chạy riêng hai bước thành công và xác nhận OpenAPI test. Migration SQL chưa được chạy hoặc kiểm chứng trên PostgreSQL. Không ghi `csfa`.

**Bước tiếp:** tiếp tục task K030419 và các module K03 còn lại; xác minh metadata `dmdm` trước khi hoàn thiện delete. Chỉ kiểm chứng migration và chạy integration tổng hợp trên DB synthetic được xác nhận sau khi hoàn thành code toàn K03.

## Cập nhật 2026-12-19 — Lập change migrate toàn bộ API K03

Đã lập OpenSpec `migrate-k03-api` cho **68 route thuộc 20 module K03**, xác nhận từ `awa-be/config/routes.js`; route inventory trong spec khớp 68/68. Con số 50 và trạng thái “chưa có controller K03” ở ghi chú cũ đã lỗi thời: K030415 hiện đã có implementation trong AWA Next, các module còn lại chưa migrate.

Change có đủ proposal/spec/design/tasks và strict validation đạt 3/3 changes. Tiến độ checklist là 1/24: phần implementation/unit/HTTP của K030415 đã có; 19 module còn lại và inventory/coverage test vẫn cần làm. Người dùng chọn giữ token + login-only cho toàn K03, không thêm menu/action ACL; rủi ro là mọi tài khoản đăng nhập có thể gọi API ghi.

Theo chỉ đạo, PostgreSQL integration sẽ chạy sau khi migrate code đủ 68 route, trên DB synthetic riêng; không ghi `csfa`. K030415 vẫn còn task integration trong change riêng `migrate-k030415-api` (6/7).

**Bước tiếp:** Apply `migrate-k03-api`; migrate và test từng module, dừng module nào khi thiếu source/schema/rule. Chỉ khi toàn bộ code đã có mới chạy integration tổng hợp, sau đó đối soát và cập nhật cả hai change.

## Cập nhật 2026-12-19 — Apply API K030415, 6/7 tasks

OpenSpec `migrate-k030415-api` đã hoàn tất 6/7 tasks. Năm route đọc/tìm kiếm/thêm/sửa/xóa đã có controller/repository; thao tác ghi dùng SQL bind, actor từ token và audit cùng transaction. Delete kiểm tra metadata tham chiếu đã xác minh, gồm `cdtk` chỉ cho `dmtknh`; nếu metadata bắt buộc thiếu thì fail-closed. OpenAPI/Postman đã sinh đủ năm route.

Kiểm thử targeted đạt 7/7; `npm.cmd test` đạt 46, lỗi 0, bỏ qua 6 integration opt-in; `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd run api:generate` và `openspec validate --all --strict --json` (2/2 changes) đều đạt. Đây chưa phải kiểm chứng nghiệp vụ hoặc DB thật cho K030415.

**Còn chờ:** task 4.1 cần PostgreSQL synthetic riêng để kiểm tra cả năm route, tham chiếu, audit, commit và rollback. `.env.local` hiện trỏ `csfa`, không được dùng để ghi; chưa có DB K030415 synthetic được xác nhận. Cần người dùng chỉ định DB synthetic sẵn có hoặc cho phép tạo DB riêng trước khi chạy integration.

**Bước tiếp:** (1) xác nhận DB synthetic/cho phép tạo DB riêng; (2) chạy integration K030415; (3) cập nhật bằng chứng và kết luận giới hạn trước khi archive.

## Cập nhật 2026-12-19 — Đề xuất batch API K030415 (chưa implementation)

Đối chiếu OpenSpec và route inventory: `migrate-k021901-replace` đã hoàn tất 9/9; K02 còn 1/62 route là `PUT /k022105/calculate-allocation`, nhưng routine nguồn lồng vẫn chưa đủ. Inventory legacy ghi nhận 50 route K03 thuộc 20 mã chức năng; AWA Next hiện chưa có controller K03. Không chọn migrate toàn K03 trong một change.

Đã lập change OpenSpec `migrate-k030415-api` cho năm route add/get/search/update/delete. Người dùng chọn giữ auth token + login-only, không thêm quyền menu theo hành động; đây là chính sách riêng của batch này và rủi ro mọi tài khoản đăng nhập có thể sửa danh mục đã ghi trong spec/design. Phát hiện search legacy truyền `search.value` trong khi service đọc `where.params`, nên không bind search text; `select`/`sort` nhận từ caller cũng được ghép trực tiếp vào SQL. Kế hoạch yêu cầu bind value và allowlist identifier.

**Blocker trước Apply:** chưa xác minh schema PostgreSQL `dmtknh`/`v_dmtknh` hoặc định nghĩa/semantics `CheckDeleteListId` cho danh mục này. Tasks yêu cầu chỉ đọc nguồn phi production và dừng nếu thiếu bằng chứng; không truy cập/ghi production. Proposal, spec, design và tasks đã tạo; OpenSpec strict validation đạt 2/2 changes. Chưa sửa code hoặc chạy app tests.

**Bước tiếp:** lấy/đọc nguồn schema và kiểm tra tham chiếu trên môi trường phi production được phép; review batch; sau đó người dùng yêu cầu Apply riêng trước khi triển khai.

## Cập nhật 2026-12-19 — Apply K021901 replace, 9/9 tasks

OpenSpec `migrate-k021901-replace` đã hoàn tất 9/9 tasks (1.1–1.3, 2.1–2.3, 3.1–3.3). Route `PUT /k021901/replace`, quyền `edit` menu `02.19.01`, validation, thao tác thay mã, 19 bảng số dư, tham chiếu, trường tìm kiếm và audit trong cùng transaction đã được triển khai. Các quyết định hiện có gồm từ chối mã cũ=mã mới, trả not found khi không có mã nguồn, giữ `tk_me` của mã đích, ánh xạ status từ chối và lấy actor từ identity đã xác thực.

Sau khi xác nhận với người dùng, các giá trị `NULL` trong cùng cột khóa nhóm số dư được xem là tương đương nếu các khóa còn lại trùng nhau. Catalog PostgreSQL non-production xác nhận các khóa nhóm trong 19 bảng đều cho phép `NULL`; code dùng `IS NOT DISTINCT FROM` cho các phép nối tổng hợp/nguồn/đích. Integration fixture có ca gộp số dư khi khóa `ma_dvcs` là `NULL`.

Integration PostgreSQL K021901 đạt 1/1 trên database riêng `awa_k021901_synthetic`. Kết nối dùng cấu hình local từ `.env.local` nhưng override `PGDATABASE`; database `csfa` không bị ghi. Test fixture đã tạo schema, bảng và dữ liệu synthetic trong DB riêng; DB được giữ lại sau test, không tự xóa.

Đối soát chỉ đọc trên fixture ghi nhận: 100→200 giữ `tk_me` của đích, cộng `cdtk` 10+5=15, đổi tham chiếu sang 200 và tính lại search; 110→120 chuyển số dư 7; 160→161 gộp khóa `ma_dvcs = NULL` 11+5=16 thành một dòng. Chỉ `cdtk` có dữ liệu trong 19 bảng; owner sau đó duyệt phạm vi fixture này là đủ đại diện cho task 3.3, nhưng kết quả không chứng minh parity toàn bộ hay nghiệm thu production.

Kiểm chứng trên Node 24.22.3: `npm.cmd test` đạt 40, lỗi 0, bỏ qua 6; integration riêng `node --env-file=.env.local --import tsx --test test\k021901-replace.test.ts` với `PGDATABASE=awa_k021901_synthetic` và `AWA_K021901_INTEGRATION=1` đạt 1/1; `npm.cmd run typecheck` đạt; `npm.cmd run build` đạt; `npx --offline --yes @fission-ai/openspec@2.4.1 validate --all --strict --json` hợp lệ 1/1; `git diff HEAD --check` đạt. Test integration trong `npm test` vẫn skip mặc định nếu không bật opt-in.

Owner đã duyệt expected results và phạm vi fixture hiện tại là đủ đại diện cho task 3.3. Giới hạn được giữ nguyên: fixture chỉ seed số dư ở `cdtk` và một tập tham chiếu nhỏ; không đối chiếu trực tiếp với routine SQL Server và không chứng minh parity trên toàn bộ 19 bảng/239 bảng metadata hoặc production readiness.

**Bước tiếp:** review change đã hoàn tất và quyết định có archive hay không. Nghiệm thu production/parity vẫn cần dữ liệu và kiểm chứng riêng; không suy ra từ trạng thái OpenSpec 9/9.

## Cập nhật 2026-12-19 — Apply K021901 replace tạm dừng tại task 1.2

Người dùng yêu cầu Apply change `migrate-k021901-replace`. OpenSpec báo schema `spec-driven`; sau khi đọc nguồn và cập nhật artifacts, tiến độ là 1/9. Task 1.1 hoàn tất: qua kết nối loopback PostgreSQL 18.7 cấu hình trong `.env.local`, chỉ đọc routine/catalog cùng một dòng cấu hình `dmdm` trong transaction `READ ONLY`, sau đó `ROLLBACK`. Không gọi procedure, không đọc hàng tài khoản/dữ liệu nghiệp vụ và không ghi DB.

Đã ghi đồ thị routine, bảng/tác động, 23 trường tham chiếu, 239 bảng đổi mã, 42 bảng kiểm tra xóa, search, audit và các status `1/2/3` trong `openspec/changes/migrate-k021901-replace/design.md`. Đã Việt hóa proposal, design, spec và tasks. Chưa sửa code hoặc chạy test ứng dụng.

**Blocker hiện tại:** routine không có nhánh no-op khi mã cũ/mới trùng nhau; phân tích tĩnh cho thấy nhánh không có tài khoản con có thể xóa dòng `dmtk0` cũ mà không tạo lại, nên cần chốt từ chối hay hành vi khác. Cũng cần quy tắc `tk_me` khi mã đích đã tồn tại, và ánh xạ status từ chối `1`/yêu cầu xác nhận xóa tài khoản con `2` (API cũ luôn truyền `is_deleted=0` và bỏ qua kết quả). Cần quyết định của chủ nghiệp vụ và cập nhật spec/design trước implementation. Không tuyên bố parity với SQL Server; nguồn được đọc là routine PostgreSQL đang triển khai ở môi trường non-production.

## Cập nhật 2026-12-19 — Plan OpenSpec cho K021901 replace

Đã lập change `migrate-k021901-replace` tại `openspec/changes/`: proposal, spec capability `account-catalog`, design và checklist tasks. Người dùng chọn quyền `edit` menu `02.19.01`; plan ghi rõ đây là thay đổi so với legacy login-only. OpenSpec strict validation đạt 1/1 change, không có issue. Tất cả tasks implementation/nghiệm thu vẫn chưa làm; không có code nghiệp vụ thay đổi.

Đã xác minh legacy route `PUT /k021901/replace`, policy đăng nhập, input bắt buộc và giới hạn 16 ký tự cho `old_tk0`/`new_tk0`. Service gọi `ChangeOrIncludeTK` rồi audit, nhưng routine bỏ qua status trả về; actor audit lấy từ request parameter và SQL audit được nội suy. AWA Next chưa có route này; helper đổi mã hiện tại chỉ hỗ trợ `dmqs`/`dmdvcs`, không dùng trực tiếp cho `dmtk0`.

**Blocker trước implementation:** cần định nghĩa đầy đủ `ChangeOrIncludeTK`/phụ thuộc, cấu hình `dmdm` của `dmtk0` và `smdm_update_search`. Chưa có các nguồn này trong repository; chưa truy cập DB, chưa gọi routine hay đọc/ghi dữ liệu. Bước tiếp: lấy nguồn qua đường chỉ đọc được cấp phép, làm rõ xung đột/mã tương đương/cấp tài khoản; cập nhật artifacts rồi mới bắt đầu Apply theo yêu cầu mới.

## Cập nhật 2026-12-19 — Thiết lập OpenSpec

Đã khởi tạo OpenSpec CLI 2.4.1 với schema `spec-driven`, skills project-scope cho GitHub Copilot và artifact tiếng Việt. Quy tắc migration được cấu hình tại `openspec/config.yaml`; `.agents/skills/awa-next-progress` vẫn được giữ nguyên. README và AGENTS hướng dẫn cách dùng OpenSpec theo từng change. `openspec list --json` nhận đúng root; `openspec validate --all --json` không báo lỗi, hiện chưa có change/spec nào để kiểm tra. Chưa tạo change nghiệp vụ hoặc kiểm thử ứng dụng.

Theo duyệt của người dùng, đã rút gọn riêng mục `Thực hiện mỗi chức năng` trong `docs/WORKFLOW.md` để dùng OpenSpec cho trình tự theo change. Giữ lại nội dung riêng về transaction, kiểm thử DB/đối soát, Definition of Done và bàn giao; không xóa tài liệu domain, tiến độ hoặc lịch sử.

Ưu tiên tiếp theo: dùng OpenSpec cho change API tiếp theo khi đã đủ nguồn; tiếp tục giữ các tài liệu domain, tiến độ và bằng chứng làm nguồn dự án.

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
