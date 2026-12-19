# Nhật ký session

Ghi mới nhất lên đầu; không ghi credential, token, dữ liệu khách hàng hoặc chi tiết có thể tiết lộ bí mật.

## 2026-12-19 — Apply K030124 tạm dừng tại task 2.5

- **Mục tiêu/phạm vi:** tiếp tục `migrate-k03-api`; đọc context OpenSpec và lần theo nguồn legacy cho K030124 trước implementation.
- **Bằng chứng route/service:** policy `token-auth` + `is-log-in`. Controller yêu cầu `year2`, `tk`, `ma_dvcs`, kiểm tra `year2` bằng `isNumberValue` nếu truthy, lấy `user_name` từ auth, gọi `k03.spService.Cakusdkc`, rồi gọi audit `UpdateUserLog2`. Service bind routine arguments, catch lỗi routine và trả `false`; controller đổi thành `ACTION_EDIT_FAIL`. Routine đặt `user_id=1` khi tái tạo các dòng.
- **Bằng chứng database:** theo chỉ thị người dùng, dùng `.env.local` để kết nối `127.0.0.1:5432/csfa`, PostgreSQL 18.7. Mỗi truy vấn chỉ đọc `pg_proc`, `pg_namespace`, `pg_class`, `pg_attribute`, `pg_constraint`, `pg_trigger`, `pg_type`/sequence metadata và `pg_get_viewdef`; bao trong `BEGIN READ ONLY`/`ROLLBACK`. Không đọc hàng nghiệp vụ, giá trị config, gọi routine hay ghi DB. Lấy definitions `Cakusdkc`, `getsdku_dvcs`, helper ngày và `UpdateUserLog2`; `cdku.stt_rec` là `NOT NULL`, không default, sequence `dbo.cdku_stt_rec_seq`; `v_cdku`/`v_ct00` có, `dbo.v_cdku11` không có nhưng bảng `cdku11` có các cột được helper chiếu.
- **Blocker/decision:** `getsdku_dvcs` có nhánh chọn `dbo.v_cdku11`; chưa xác nhận dùng bảng `cdku11` trực tiếp có tương đương view dự kiến. Cần chốt nguồn `user_id` do routine hiện đặt hằng số 1. Chưa sửa implementation hoặc OpenSpec checkbox.
- **Lỗi legacy đã xác minh:** khi `ma_dvcs` khác rỗng, `Cakusdkc` thay điều kiện tài khoản prefix bằng filter đơn vị trong tính số dư, nhưng xóa theo cả prefix và đơn vị; có thể chèn số dư ngoài prefix. Người dùng đã chọn giữ đồng thời hai filter cho migration. `UpdateUserLog2` có nhánh ghi `userlogs` và upsert `userlog2`; lỗi audit bị service bắt thành `false` nhưng controller bỏ qua, nên có thể trả success dù audit thất bại. Routine nối chuỗi tạo filter động; migration phải bind input.
- **Thay đổi/kiểm thử:** cập nhật `openspec/changes/migrate-k03-api/design.md`, `docs/PROGRESS.md`, file log này; không sửa code, OpenSpec task checkbox hoặc DB. Kiểm tra catalog chỉ đọc thành công; không chạy test ứng dụng.
- **Trạng thái:** `migrate-k03-api` schema `spec-driven`, **7/24**; task 2.5 chưa hoàn tất. Các task còn lại: K030101/102/103/104/122, sáu grid, ba calculate, integration tổng hợp 68 route và kiểm chứng cuối.
- **Bước tiếp:** chờ quyết định xử lý `v_cdku11` bị thiếu và nguồn actor `user_id`; sau đó tiếp tục K030124. Không ghi `csfa` hoặc chạy integration.

## 2026-12-19 — Implement K030416, tiến độ 7/24

- **Mục tiêu/phạm vi:** hoàn tất task 2.3 của `migrate-k03-api` cho sáu route K030416; không chạy PostgreSQL integration.
- **Bằng chứng/contract:** dùng controller/service legacy và metadata đã đọc chỉ-đọc trong `csfa`. Giữ hành vi merge khi mã mới đã tồn tại; từ chối mã cũ/mới tương đương theo guard dùng chung. Không gọi routine, đọc hàng nghiệp vụ hoặc ghi DB.
- **Thay đổi:** thêm controller/repository K030416 cho add/get/search/update/delete/replace; bind giá trị, allowlist field/sort, kiểm tra tham chiếu fail-closed, cập nhật tham chiếu/search và audit trong transaction. Thêm sáu route vào AppModule, HTTP/repository tests; mở rộng helper rename/reference cho `dmku`; sinh OpenAPI/Postman; đánh dấu task 2.3.
- **Kiểm thử/kết quả:** với Node 24.22.3, `node --import tsx --test test\\openapi.test.ts test\\k030416-http.test.ts test\\k030416-repository.test.ts test\\rename-list.test.ts test\\check-delete-list-id.test.ts test\\k03-routes.test.ts` đạt 15/15; `node node_modules\\typescript\\bin\\tsc --noEmit --pretty false` và `node node_modules\\typescript\\bin\\tsc -p tsconfig.build.json --pretty false` đạt; `node scripts\\generate-openapi.cjs` thành công; `npx --offline --yes @fission-ai/openspec@2.4.1 validate --all --strict --json` hợp lệ 3/3 changes.
- **Giới hạn/rủi ro:** `npm.cmd run api:generate` crash `0xC0000005` ở tiến trình npm-script; gọi riêng compiler và generator đều thành công, test artifact xác nhận output. Không chạy DB integration, không kiểm chứng parity trên dữ liệu đại diện và không business-accept K030416. Không ghi `csfa`.
- **Trạng thái:** `migrate-k03-api` đạt 7/24. K030124 tiếp theo có blocker nguồn/semantics đã ghi trong design; không triển khai theo suy đoán. Integration tổng hợp vẫn chờ task 6.1 sau khi đủ code K03.

## 2026-12-19 — Implement K030625 và unique migration

- **Mục tiêu/phạm vi:** hoàn tất task 2.6 trong `migrate-k03-api` theo policy duplicate đã chốt; không áp dụng migration lên database.
- **Bằng chứng legacy:** route add kiểm tra `get(params)`, nhưng service `get` chỉ lọc `stt_rec` trong khi add không gửi trường này; do đó legacy không chặn duplicate theo khóa tỷ giá. AWA Next giữ audit trong transaction và dùng unique constraint làm điểm bảo vệ cạnh tranh.
- **Thay đổi:** thêm `sql/004_dmtgntcl_unique_rate.sql` (dọn duplicate theo `(ma_nt, nam, ky)`, NULL xem như bằng nhau, giữ `stt_rec` thấp nhất, fail/rollback nếu các dòng thấp nhất đồng hạng, thêm unique constraint); map đúng SQLSTATE/constraint cho add/update; giữ lỗi DB khác thành 503 và bảo toàn cause nội bộ; đăng ký 5 route K030625; cập nhật HTTP/repository/route tests, OpenAPI và Postman.
- **Kiểm thử/kết quả:** K030625 repository/HTTP và route tests đạt 5/5; `test/openapi.test.ts` đạt 1/1; `npm.cmd run typecheck` đạt; `tsc -p tsconfig.build.json` và `node scripts/generate-openapi.cjs` chạy riêng đều exit 0; `openspec validate --all --strict --json` hợp lệ 3/3 changes; task `migrate-k03-api` là 5/24.
- **Giới hạn/rủi ro:** `npm.cmd run api:generate` hai lần crash với exit `0xC0000005` sau khi in lệnh `tsc`, trước thông báo generator; chạy riêng `tsc` và generator đều thành công, OpenAPI test xác nhận output. Migration SQL chưa được áp dụng hoặc kiểm chứng trên PostgreSQL; chưa đọc dữ liệu nghiệp vụ nên không biết số duplicate/NULL thực tế. Không ghi `csfa`; tests hiện là unit/HTTP/mock, không phải DB integration.
- **Bước tiếp theo:** tiếp tục K030419 và các module còn lại; kiểm chứng migration K030625 trên DB synthetic riêng đã được xác nhận trong task 6.1 sau khi migrate đủ K03.

## 2026-12-19 — Chốt uniqueness K030625 và cập nhật kế hoạch

- **Mục tiêu/phạm vi:** tiếp tục OpenSpec `migrate-k03-api`; làm rõ policy duplicate K030625 và giữ việc PostgreSQL integration tổng hợp đến sau khi migrate đủ K03.
- **Quyết định:** khóa duy nhất là `(ma_nt, nam, ky)`; NULL được tính bằng nhau; khi dọn dữ liệu giữ `stt_rec` thấp nhất. Nếu nhiều dòng đồng hạng thấp nhất thì migration phải rollback, không xóa tùy ý. Chỉ tạo migration SQL thủ công trong repository; không tự áp dụng lên database.
- **Thay đổi:** cập nhật proposal, design, spec delta và task 2.6/6.1 trong `openspec/changes/migrate-k03-api`; cập nhật snapshot `docs/PROGRESS.md`. Design đề xuất `sql/004_dmtgntcl_unique_rate.sql`, unique constraint `NULLS NOT DISTINCT`, xử lý unique violation thành lỗi duplicate và kiểm chứng trên DB synthetic ở phase cuối.
- **Kiểm thử/kết quả:** `openspec validate --all --strict --json` hợp lệ 3/3 changes; `git diff --check` cho OpenSpec artifacts sạch. Apply status vẫn 4/24 tasks, `ready`.
- **Giới hạn/rủi ro:** chưa đọc hàng nghiệp vụ nên không biết có duplicate/NULL thực tế; migration file chưa tạo và chưa chạy. Dọn trùng sẽ xóa dữ liệu nếu được áp dụng và không thể phục hồi sau commit nếu không có backup. Không ghi `csfa`; chưa chạy PostgreSQL integration.
- **Bước tiếp theo:** implement migration file và K030625 unique-conflict behavior/tests/route; sau đó tiếp tục các module K03. Chỉ kiểm chứng DDL trên DB synthetic được xác nhận riêng khi tới task 6.1.

## 2026-12-19 — Apply tranche danh mục K03

- **Mục tiêu/phạm vi:** tiếp tục `migrate-k03-api`; triển khai và tích hợp K030120, hoàn thiện bước đầu K030625, giữ các module thiếu nguồn ở trạng thái chưa hoàn tất.
- **Bằng chứng source:** K030120 legacy add/update lấy năm từ `dmstt.ngay_ky1`, kiểm tra duplicate theo `(ma_dvcs, ma_ku, tk, nam)`; delete trực tiếp không có reference check trong controller/service. K030625 legacy add yêu cầu `ma_nt`, `nam`, `ky`; có gọi `get(params)` để kiểm tra trùng, nhưng service `get` chỉ lọc `stt_rec` trong khi add không có `stt_rec`, nên ý định duplicate không được thực thi rõ ràng. Delete trực tiếp, không có reference check trong controller/service.
- **Bằng chứng DB:** trong transaction `BEGIN READ ONLY`/`ROLLBACK`, chỉ đọc system catalogs của `csfa.dbo`; không đọc hàng nghiệp vụ hoặc ghi DB. `cdku.stt_rec`/`dmtgntcl.stt_rec` là `integer NOT NULL`, mỗi bảng có sequence liên kết nhưng không có default expression. `v_cdku` có `stt_rec`; `v_dmtgntcl` không có `stt_rec`/`status`, có `ten_nt`/`ten_nt2`. Không thấy FK tham chiếu hoặc unique constraint tới/trên hai bảng.
- **Thay đổi:** K030120 hiện có 5 route; đăng ký controller/repository trong `src/app.module.ts`, thêm `test/k03-routes.test.ts`, bind sequence ID, query/search allowlist theo cột view đã xác minh, transaction/audit, giữ error contract HTTP 400. Bỏ advisory lock mới khỏi duplicate check do hướng dẫn dự án hoãn thay đổi locking ngoài K020101; race condition của duplicate check vẫn còn và đã ghi nhận. K030625 sửa validation bắt buộc `nam`/`ky`, sequence insert, allowlist `ten_nt`/`ten_nt2`; chưa đăng ký route để chờ quyết định duplicate semantics.
- **OpenSpec/docs:** task 2.4 được đánh dấu hoàn tất; tổng 4/24. Task 2.6 giữ mở tới khi xác định duplicate policy K030625. Cập nhật design, progress và log.
- **Kiểm thử/kết quả:** Node 24.16.0 targeted tests K030120/K030419/K030625 và route/OpenAPI đạt 11/11; `npm.cmd run typecheck`, `npm.cmd run api:generate` (gồm build) đạt; `openspec validate --all --strict --json` hợp lệ 3/3 changes; `git diff HEAD --check` không có lỗi whitespace, có cảnh báo chuẩn hóa CRLF. K030625 chỉ được kiểm thử module, chưa đăng ký route. Chưa chạy PostgreSQL integration.
- **Giới hạn/rủi ro:** K030419 thiếu delete; cần được phép xác minh config `dmdm` trước khi hoàn thiện. K030124 còn thiếu routine/helper/view semantics. Không kết luận parity hoặc nghiệm thu nghiệp vụ.
- **Input cần chờ:** xác nhận có nên chặn duplicate K030625 theo khóa `(ma_nt, nam, ky)`; nếu có, xác nhận cho phép dùng advisory transaction lock ở cấp ứng dụng (không đổi schema), nếu không thì ghi nhận và giữ hành vi legacy đang không chặn duplicate.
- **Bước tiếp theo:** chờ quyết định K030625; sau đó tiếp tục migrate module đủ nguồn và cập nhật evidence trước mỗi lần đánh dấu task.

## 2026-12-19 — Bắt đầu apply OpenSpec toàn bộ K03

- **Mục tiêu/phạm vi:** bắt đầu `migrate-k03-api`; giữ PostgreSQL integration tổng hợp ở task cuối sau migration code đủ 68 route.
- **Kiểm kê:** đối chiếu chỉ-đọc `D:\Project\AWA\awa-be\config\routes.js` với spec bằng script Node; kết quả 68 route, 20 module, thiếu/thừa 0. Đối chiếu `config/policies.js`: đủ 20 module, cùng policy `token-auth` + `is-log-in`.
- **Rà contract/database:** bốn nhóm độc lập rà controllers/services/callers theo 20 module. Theo xác nhận người dùng, chỉ đọc `pg_proc`/`pg_namespace` trong `csfa.dbo` bằng `BEGIN READ ONLY`: tìm thấy 22 routine đích, 39 dependency names (41 overload/signatures) và 15 routine con bổ sung; không gọi routine, đọc bảng nghiệp vụ hay ghi DB. Body xác nhận `Cakusdkc` xóa/chèn lại `cdku`, `ChangeListId` cập nhật động theo `dmdm`, posting ghi `CT00`/`CTTT20`/`CTTT30`/`CTGT30` và số dư, calculate có thể gọi posting. Các routines đã đọc không khai báo transaction boundary tường minh. `changevaluefieldsintable` là stub; nhiều nested helpers/views/constraints/write set động và transaction caller chưa rõ.
- **Bằng chứng schema:** chỉ đọc cột/kiểu từ system catalogs cho các bảng/view catalog được service gọi trực tiếp; không đọc dữ liệu nghiệp vụ. Chưa đối chiếu đầy đủ view definitions, constraints/triggers hoặc schema của mọi bảng phụ thuộc.
- **Thay đổi:** đồng bộ bảng method/path K03 vào `docs/BUSINESS_INVENTORY.md`; ghi contract đã thấy và blocker từng module vào OpenSpec design; cập nhật tiến độ apply. Hoàn tất task inventory và mapping (1.1, 1.2).
- **Kiểm thử/kết quả:** kiểm tra inventory/policy 68/68 route, 20/20 policy; strict OpenSpec validate change đạt 1/1; `git diff --check` sạch. Chưa chạy test code hay DB integration.
- **Giới hạn/rủi ro:** nhiều thay đổi staged/unstaged có trước lượt này; giữ nguyên. Chưa bắt đầu migration code; cần giải quyết stub, runtime metadata và nested effects trước khi triển khai route chịu ảnh hưởng. Login-only cho phép mọi tài khoản đã đăng nhập gọi API ghi theo quyết định hiện có.
- **Bằng chứng bổ sung:** `Cacntg;41/46/51/56` ghi vào các cặp PH/CT tương ứng; `UpdateCL_TGGS` gọi posting; `changevaluefieldsintable` là stub; `smdm_update_search` cập nhật cột `search` theo `dmdm`; voucher posting có dynamic SQL và helper phân bổ/số chứng từ. Các routine con sâu hơn, view definitions, runtime `dmdm` config và transaction caller chưa đầy đủ.
- **Triển khai đang chạy:** giao 4 agent làm module riêng K030419, K030120, K030625, K030124; không sửa file chung. K030124 phải dừng nếu thiếu bằng chứng đầy đủ. Chưa có thay đổi code tích hợp/test trong tranche này.
- **Bước tiếp:** tích hợp các module đủ nguồn sau khi agent hoàn tất; dừng và ghi blocker module nào chưa đủ contract. PostgreSQL integration toàn K03 chỉ sau khi đủ code và trên DB synthetic được xác nhận.

## 2026-12-19 — Lập OpenSpec migrate toàn bộ K03

- **Mục tiêu/phạm vi:** mở rộng yêu cầu từ batch K030415 sang toàn bộ API K03; không triển khai code trong bước lập kế hoạch.
- **Inventory xác minh:** `awa-be/config/routes.js` có 68 route definitions thuộc 20 module (K030101, K030102, K030103, K030104, K030120, K030122, K030124, K030201, K030202, K030229, K030343, K030345, K030348, K030415, K030416, K030419, K030605, K030610, K030615, K030625). Route entries trong spec đếm được 68/68. `awa-be/config/policies.js` áp dụng token + login cho cả 20 module.
- **Quyết định người dùng:** giữ token + login-only cho toàn K03, không thêm quyền menu/action. Integration PostgreSQL tổng hợp thực hiện sau khi code migration đủ toàn bộ route.
- **Artifacts:** tạo `openspec/changes/migrate-k03-api/{proposal.md,design.md,tasks.md}` và `specs/accounting/k03-api/spec.md`; tasks chia theo 20 module, giữ K030415 là code đã có nhưng chưa integration. Cập nhật `docs/PROGRESS.md` để thay số inventory cũ 50 bằng kết quả xác minh hiện tại.
- **Kiểm thử/kết quả:** `openspec validate --all --strict --json` hợp lệ 3/3 changes; so sánh route definitions và route entries trong spec: 68/68. Không sửa implementation code và không truy cập/ghi database.
- **Giới hạn/rủi ro:** K030415 vẫn ở 6/7, thiếu PostgreSQL integration. Schema/routine/caller của 19 module còn lại chưa được rà đầy đủ. Login-only đồng nghĩa mọi tài khoản đăng nhập có thể gọi API ghi; đây là quyết định có chủ đích. Chưa có integration DB synthetic; không dùng `csfa`.
- **Bước tiếp:** Apply `migrate-k03-api`, migrate/test module-by-module, chỉ chạy PostgreSQL integration tổng hợp sau khi toàn bộ code K03 hoàn tất.

## 2026-12-19 — Apply K030415: hoàn tất routes và kiểm thử unit, 6/7 tasks

- **Mục tiêu/phạm vi:** tiếp tục OpenSpec `migrate-k030415-api` từ 4/7; triển khai delete và chạy xác minh cuối không ghi DB.
- **Luồng delete đã xác minh:** legacy `k030415Controller.delete` yêu cầu `tk`, lấy actor đã đăng nhập và gọi `k030415Service.del`. Nhánh PostgreSQL gọi `CheckDeleteListId`, chỉ DELETE khi không có tham chiếu, yêu cầu có dòng bị ảnh hưởng rồi ghi `UpdateUserLog2` action `delete` trong transaction; lỗi nghiệp vụ trả `ACTION003`. Routine hiện tại không chạy được vì thiếu wrapper `tsqlcompat.exec_tsql`; chỉ dùng semantics tĩnh đã ghi ở design và metadata đã đọc chỉ-đọc.
- **Thay đổi:** thêm `DELETE /k030415/delete`; repository chạy check/delete/audit trong cùng transaction; chỉ `dmtknh` bỏ `cdtk` khỏi exclusion toàn cục, metadata K030415 thiếu thì từ chối fail-closed. Thêm test cho tham chiếu cdtk, giữ exclusion các catalog khác, metadata thiếu, delete success/blocked/missing/audit rollback và HTTP auth/validation/actor. Sinh lại OpenAPI/Postman đủ năm route.
- **Files:** `src/catalog/shared/check-delete-list-id.ts`, `src/accounting/k030415/k030415.controller.ts`, `src/accounting/k030415/k030415.repository.ts`, `test/check-delete-list-id.test.ts`, `test/k030415-http.test.ts`, `test/k030415-repository.test.ts`, `docs/api/openapi.json`, `docs/api/awa-next.postman_collection.json`, OpenSpec tasks và tiến độ/log.
- **Kiểm thử:** Node 24.22.3: targeted `node --import tsx --test test\\openapi.test.ts test\\check-delete-list-id.test.ts test\\k030415-http.test.ts test\\k030415-repository.test.ts` đạt 7/7; `npm.cmd test` đạt 46, lỗi 0, skip 6; `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd run api:generate` đạt; `openspec validate --all --strict --json` hợp lệ 2/2. `git diff --check` không có lỗi whitespace; Git có cảnh báo chuẩn hóa CRLF cho một số file.
- **Chưa kiểm thử/rủi ro:** không chạy PostgreSQL integration; không dùng `csfa` để ghi. Test repository xác minh nhánh callback/rollback giả lập, chưa xác minh commit/rollback thật, kết quả routine trên PostgreSQL hay đối soát nghiệp vụ. DB synthetic riêng chưa được xác nhận/cho phép tạo. Helper tham chiếu hiện có thể truy vấn từng candidate tuần tự; chưa benchmark.
- **Trạng thái:** task 3.2 hoàn tất; task 4.2 hoàn tất; tổng 6/7. Task 4.1 còn mở. Không kết luận parity hoặc business acceptance.
- **Bước tiếp:** người dùng chỉ định DB synthetic riêng hiện có hoặc cho phép tạo DB mới; sau đó chạy fixture integration cả năm route và ghi giới hạn nghiệm thu.

## 2026-12-19 — Inventory và lập plan batch API K030415

- **Mục tiêu/phạm vi:** xác định cách migrate nhiều API; rà route inventory, tiến độ AWA Next và source legacy để đề xuất batch đầu tiên. Chỉ lập kế hoạch, không implementation.
- **Inventory:** OpenSpec hiện có `migrate-k021901-replace` 9/9. K02 còn route K022105 calculate-allocation nhưng routine nguồn lồng chưa đủ. Legacy route inventory ghi 50 API K03 thuộc 20 mã chức năng; AWA Next chưa có controller K03.
- **Batch đề xuất:** tạo `openspec/changes/migrate-k030415-api/` cho năm route `POST /add`, `GET /get`, `PUT /search`, `PUT /update`, `DELETE /delete`. Căn cứ: các route cùng dùng `dmtknh`/`v_dmtknh`, cùng service và có thể kiểm thử như một lát cắt.
- **Bằng chứng/rủi ro:** legacy `k030415Controller.search` tạo `search.value` nhưng `k030415Service.search` đọc `where.params`, nên search text không được bind. `select`/`sort` caller-controlled được nội suy SQL. CRUD chưa đồng nhất transaction/audit; xóa dựa `CheckDeleteListId`. Chưa tìm thấy routine definition trong source SQL đã rà và chưa xác minh PostgreSQL schema. Người dùng chọn token + login-only, không menu ACL; đây là rủi ro có chủ đích riêng của batch.
- **Artifacts:** proposal, spec `accounting/k030415-catalog`, design và tasks; tasks bắt đầu bằng xác minh schema/routine chỉ đọc, dừng khi nguồn thiếu.
- **Kiểm thử/kết quả:** `npx --offline --yes @fission-ai/openspec@2.4.1 validate --all --strict --json` đạt 2/2 changes, không issue. Không chạy app tests vì không thay đổi code.
- **Bước tiếp:** review batch; lấy schema/routine từ nguồn phi production được phép; Apply chỉ sau yêu cầu riêng của người dùng.

## 2026-12-19 — Owner duyệt fixture đối soát K021901, tiến độ 9/9

- **Mục tiêu/phạm vi:** hoàn tất task 3.3 sau khi owner xem bằng chứng đối soát synthetic.
- **Xác nhận:** owner duyệt expected results và xác nhận phạm vi fixture hiện tại đủ đại diện cho change. Dựa trên xác nhận đó, task 3.3 được đánh dấu hoàn tất; OpenSpec `migrate-k021901-replace` đạt 9/9.
- **Bằng chứng đã trình:** read-only query trên `awa_k021901_synthetic`: 100→200 giữ `tk_me=KEEP`, `cdtk` cộng 10+5=15, tham chiếu fixture sang 200 và search chứa 200/USD; 110→120 chuyển số dư 7; 160→161 với `ma_dvcs=NULL` cộng 11+5=16, còn một dòng đích.
- **Giới hạn được ghi nhận:** chỉ `cdtk` có dữ liệu trong 19 bảng số dư; các tham chiếu là tập synthetic `dmtk`/`dmnx`/`ct00`. Đây là owner acceptance cho phạm vi fixture đã duyệt, không phải parity SQL Server, xác minh toàn bộ 19/239 bảng hay production acceptance.
- **Bước tiếp:** review change đã hoàn tất; archive là bước riêng. Giữ các giới hạn trên khi đánh giá production.

## 2026-12-19 — Đối soát chỉ đọc fixture K021901, tiến độ 8/9

- **Mục tiêu/phạm vi:** tiếp tục task 3.3; kiểm tra hậu điều kiện của integration fixture mà không thay đổi DB.
- **Nguồn/kết quả:** truy vấn trong `BEGIN READ ONLY`/`ROLLBACK` trên `awa_k021901_synthetic`, xác minh đúng database trước khi đọc. 100→200: tài khoản nguồn không còn, đích giữ `tk_me=KEEP`, `cdtk` còn một dòng đích với 10+5=15, các tham chiếu `dmtk`/`dmnx`/`ct00` trỏ mã 200, search chứa 200 và USD. 110→120 chuyển số dư 7; 160→161 với `ma_dvcs=NULL` gộp 11+5=16 và còn một dòng đích.
- **Giới hạn:** đây chỉ là fixture synthetic; trong 19 bảng số dư chỉ `cdtk` được seed dữ liệu. Owner chưa duyệt expected results/tính đại diện và chưa có dữ liệu phi production đại diện khác. Không kết luận parity hoặc nghiệm thu nghiệp vụ; OpenSpec task 3.3 vẫn mở.
- **Bước tiếp:** owner duyệt các expected results và xác nhận fixture đại diện, hoặc chỉ định các tình huống/bảng cần bổ sung trước khi đối soát. Không đánh dấu 9/9 trước khi có xác nhận.

## 2026-12-19 — Chạy integration PostgreSQL K021901, tiến độ 8/9

- **Mục tiêu/phạm vi:** cấu hình và chạy integration K021901 theo yêu cầu, hoàn tất task 3.2 nếu có đủ bằng chứng.
- **Database:** `.env.local` trỏ `127.0.0.1:5432` / `csfa` / `postgres`. Sau xác nhận của người dùng, tạo database riêng `awa_k021901_synthetic` trên PostgreSQL local; test dùng credential local nhưng override `PGDATABASE`. Không ghi `csfa`. Test fixture đã tạo schema, bảng, extension và dữ liệu tổng hợp trong database riêng; không xóa database sau test.
- **Sửa lỗi phát hiện khi chạy DB:** CTE `totals` trước đó chọn lặp khóa nhóm, gây lỗi tham chiếu cột trùng; đã sửa. Fixture tách bind giá trị tài khoản khỏi text field; assertion search không còn giả định thứ tự do routine dùng `DISTINCT` không có `ORDER BY`. Ca khóa `NULL` dùng so sánh `IS NOT DISTINCT FROM`.
- **Kiểm thử:** Node 24.22.3 `node --env-file=.env.local --import tsx --test test\k021901-replace.test.ts` với `PGDATABASE=awa_k021901_synthetic`, `AWA_K021901_INTEGRATION=1`: đạt 1/1, bao gồm gộp dữ liệu, khóa `NULL`, search, audit và rollback. `npm.cmd test`: 40 đạt, 0 lỗi, 6 bỏ qua; `npm.cmd run typecheck`: đạt; `npm.cmd run build`: đạt; `npx --offline --yes @fission-ai/openspec@2.4.1 validate --all --strict --json`: 1/1 hợp lệ; `git diff HEAD --check`: đạt.
- **Trạng thái:** đánh dấu OpenSpec task 3.2 hoàn tất, change 8/9. Task 3.3 chưa làm vì chưa có kết quả đối soát trên dữ liệu phi production đại diện được owner duyệt; không coi fixture synthetic là nghiệm thu nghiệp vụ.
- **Bước tiếp:** chuẩn bị bộ dữ liệu/expected results đại diện và xin owner xác nhận sau đối soát; giữ change mở tới khi task 3.3 có bằng chứng.

## 2026-12-19 — Sửa gộp số dư khóa NULL K021901, tiến độ 7/9

- **Mục tiêu/phạm vi:** tiếp tục Apply `migrate-k021901-replace`, xác minh cách xử lý các khóa nhóm số dư nullable và ghi nhận tiến độ.
- **Quyết định người dùng:** xem các giá trị `NULL` trong cùng cột khóa nhóm là tương đương khi gộp số dư. Catalog PostgreSQL non-production được kiểm tra trong transaction chỉ đọc (`BEGIN READ ONLY`/`ROLLBACK`) cho thấy các khóa nhóm của 19 bảng đều nullable.
- **Thay đổi:** cập nhật `specs/account-catalog/spec.md` và `design.md`; dùng `IS NOT DISTINCT FROM` khi nối tổng hợp với dòng đích, dòng nguồn và kiểm tra nhóm đích trong `src/accounting/k021901/replace-account.ts`; thêm ca integration gộp `cdtk` có `ma_dvcs = NULL` trong `test/k021901-replace.test.ts`. Sửa guard kiểu của request body trong `test/openapi.test.ts` để typecheck phân biệt `ReferenceObject`.
- **Kiểm thử:** Node 24.22.3 `npm.cmd test` đạt 40, lỗi 0, bỏ qua 6; `npm.cmd run typecheck` đạt; `npm.cmd run build` đạt; `npx --offline --yes @fission-ai/openspec@2.4.1 validate --all --strict --json` hợp lệ 1/1; `git diff HEAD --check` đạt.
- **Chưa kiểm thử/rủi ro:** integration PostgreSQL chưa chạy. `.env.local` hiện trỏ `127.0.0.1:5432` / `csfa` / `postgres`, không khớp fixture disposable `127.0.0.1:55436` / `awa_k021901_synthetic` / `awa_fixture`. Thử bật opt-in test với `.env.local` bị assertion port chặn trước khi tạo pool/kết nối; không có thao tác DB và không nới allowlist. Ca khóa `NULL` mới chỉ được thêm vào fixture, chưa chạy. Chưa đối soát dữ liệu đại diện và chưa có xác nhận nghiệp vụ; không tuyên bố parity với SQL Server.
- **Bước tiếp:** chạy task 3.2 khi PostgreSQL disposable sẵn sàng; hoàn tất task 3.3 sau khi có dữ liệu phi production đại diện được chủ nghiệp vụ duyệt. Change vẫn 7/9.

## 2026-12-19 — Apply K021901 replace, tiến độ 4/9

- **Mục tiêu/phạm vi:** tiếp tục Apply `migrate-k021901-replace`; OpenSpec schema `spec-driven`, hiện 4/9 tasks hoàn tất (1.1–1.3, 2.1).
- **Nguồn/đọc:** người dùng chỉ định `.env.local` làm cấu hình kết nối loopback non-production. Chỉ đọc định nghĩa routine/catalog PostgreSQL 18.7 và một dòng cấu hình `dbo.dmdm` trong `BEGIN READ ONLY`, cuối cùng `ROLLBACK`. Không gọi procedure, không đọc hàng tài khoản/dữ liệu nghiệp vụ, không ghi DB.
- **Bằng chứng:** ghi nhận `ChangeOrIncludeTK`, routine lồng, `ChangeListId`, kiểm tra tham chiếu, cập nhật search và audit; cấu hình có 23 field `doi_ma`, 239 bảng `doi_ma_table`, 42 bảng `xoa_table`, callback null. Schema này có 231/239 bảng cấu hình, 460 cặp bảng/cột khớp, 8 bảng cấu hình thiếu và 8 bảng search. Routine có status `1` từ chối, `2` yêu cầu xác nhận xóa tài khoản con, `3` thành công; API cũ truyền `is_deleted=0` và bỏ qua result. Một số routine nối giá trị vào SQL động; không tái sử dụng đường đó.
- **Quyết định người dùng:** mã cũ=mã mới bị từ chối; khi mã đích tồn tại giữ cấp cha mã đích; status 1 trả xung đột, status 2 yêu cầu xác nhận nhưng không xóa. Không tìm thấy frontend/caller phía client; giữ request và success response legacy, ghi khác biệt permission `edit`.
- **Thay đổi code:** thêm route và validation trong `src/accounting/k021901/k021901.controller.ts`, chữ ký repository fail-closed trong `k021901.repository.ts`, test `test/k021901-replace-http.test.ts`. Chưa triển khai thao tác DB: repo hiện trả 503 cho request hợp lệ tới khi task 2.2 hoàn tất.
- **Kiểm thử:** Node 24.22.3 `node --import tsx --test test/k021901-replace-http.test.ts` đạt 1/1; TypeScript `tsc --noEmit` dưới Node 24 đạt; OpenSpec strict validation đạt; `git diff --check` đạt. Node PATH là v20.19.0, runner thoát lỗi native cả với test baseline; dùng binary Node 24 trong `.tools` thì test mới và baseline chạy đạt.
- **Chưa kiểm thử/rủi ro:** không chạy DB integration; chưa xác nhận commit/rollback, logic 19 bảng số dư, cập nhật 231 bảng và search bằng fixture; chưa đối soát nghiệp vụ/parity SQL Server. Không dùng route đang fail-closed.
- **Bước tiếp:** thực hiện đầy đủ task 2.2/2.3 rồi mới gỡ fail-closed; sau đó cập nhật OpenAPI/Postman và chạy test Node 24.

## 2026-12-19 — Lập plan OpenSpec K021901 replace

- **Mục tiêu/phạm vi:** tạo plan cho `PUT /k021901/replace` sau khi người dùng chọn K021901 trước; không triển khai code.
- **Bằng chứng đã kiểm tra:** route ở `awa-be/config/routes.js`, policy ở `awa-be/config/policies.js`, controller `api/controllers/k02/k021901/replace.js`, service `api/services/k02/k021901Service.js`, `STORED_PROCEDURE_INVENTORY.md`, K021901 AWA Next controller/repository, shared `rename-list` và test liên quan. Legacy yêu cầu `old_tk0`, `new_tk0`, `tk_me`, giới hạn 16 ký tự cho hai mã; gọi `ChangeOrIncludeTK` với `is_deleted=0`, sau đó audit. Source body/config chưa có trong repo.
- **Artifacts:** `openspec/changes/migrate-k021901-replace/{proposal.md,design.md,tasks.md}` và `specs/account-catalog/spec.md`. Người dùng chọn quyền `edit` menu `02.19.01`, khác policy login-only ở legacy; ghi nhận vấn đề success status/audit actor và không dùng trực tiếp helper `renameList` vốn chỉ hỗ trợ `dmqs`/`dmdvcs`.
- **Kiểm thử/kết quả:** `openspec status --change migrate-k021901-replace --json` báo đủ artifacts; `openspec validate --all --strict --json` đạt 1/1; không chạy app tests vì không thay đổi code.
- **Blocker/rủi ro:** cần full `ChangeOrIncludeTK` và routine phụ thuộc, `dmdm` config của `dmtk0`, `smdm_update_search`; chưa truy cập DB hoặc production. Mọi tasks chưa thực hiện; plan chưa phải implementation hay business acceptance.
- **Bước tiếp:** lấy nguồn qua đường chỉ đọc được cấp phép; xác định same-code, target collision, parent constraints và status/error behavior; cập nhật spec/design rồi chờ yêu cầu Apply.

## 2026-12-19 — Áp dụng OpenSpec cho AWA Next

- **Mục tiêu/phạm vi:** khởi tạo quy trình spec-driven trong repo AWA Next cho các lát cắt migration; giữ thay đổi hiện có, không sửa code nghiệp vụ.
- **Thay đổi:** OpenSpec 2.4.1, schema `spec-driven`, project-scope skills cho GitHub Copilot, artifact tiếng Việt; thêm quy tắc evidence-first, blocker, transaction/SQL, an toàn DB và tiêu chí nghiệm thu vào `openspec/config.yaml`. Cập nhật `AGENTS.md`, `README.md`, `docs/PROGRESS.md`; giữ nguyên skill `.agents/skills/awa-next-progress`.
- **Kiểm thử/kết quả:** dùng Node/npm cục bộ; `openspec --version` trả 2.4.1; `openspec list --json` nhận đúng root; `openspec validate --all --json` thành công với 0 item vì chưa có change/spec. Không chạy test ứng dụng do không đổi code.
- **Tài liệu:** theo duyệt của người dùng, rút gọn riêng mục “Thực hiện mỗi chức năng” trong `docs/WORKFLOW.md` để dùng OpenSpec cho trình tự theo change. Giữ Definition of Done, yêu cầu transaction/kiểm thử/đối soát, bàn giao và toàn bộ tài liệu domain/lịch sử.
- **Giới hạn/rủi ro:** CLI cài trong prefix Node cục bộ bị Git ignore; máy mới cần cài theo README. Chưa tạo change nghiệp vụ.
- **Bước tiếp:** áp dụng OpenSpec cho một API migration khi đủ nguồn. Không đánh dấu parity/acceptance dựa riêng vào mock hoặc synthetic test.

## 2026-12-06 — Tích hợp và xác minh API K02

- Build và typecheck đạt. Node test runner chạy 44 test, 39 đạt và 5 integration opt-in được chạy riêng. Đối chiếu OpenAPI với route của AWA BE xác nhận 60/62 route K02.
- Điều phối các nhóm phân bổ, chứng từ và kết chuyển. Đăng ký controller/provider trong `src/app.module.ts`, cập nhật OpenAPI/Postman và kiểm tra qua `test/k02-routes.test.ts`.
- Xác minh K020425 tính chênh lệch tỷ giá theo đơn vị, kiểm tra chứng từ kỳ đã gắn với đơn vị khác, audit cùng transaction. K020125 tái sử dụng audit ứng dụng, tính số dư khách hàng, tồn đầu kỳ và tồn cuối kỳ. Integration synthetic kiểm tra kết quả và rollback audit cho cả hai luồng.
- Các nhóm đã chạy integration PostgreSQL synthetic cho K020110/112/120, K020140/420, K021901 CRUD, K021904, K022101, K022105 đọc/xóa và K027000. Fixture chứng từ cũng xác nhận sao chép K020140/K020420 có thể chạy lại, kiểm tra tham chiếu kỳ 12, và giữ dữ liệu đơn vị khác khi xóa K020425. Giữ dữ liệu thử và đầu ra biên dịch trong `.tools/`. Kết nối DB nguồn chỉ dùng tra cứu metadata/cấu hình ở chế độ đọc.
- Hai route còn thiếu là K021901 replace và K022105 calculate-allocation. Catalog từ môi trường cấu hình timeout khi thử lại, cache không đủ cho hai cây phụ thuộc. Đọc bản định nghĩa/cấu hình còn thiếu, chuyển từng nhánh vào code và đối soát bằng dữ liệu được duyệt. Cần thêm mẫu kiểm thử nhánh hệ số động K020140.

## 2026-12-05 — Chuyển K020110 sang code ứng dụng

- Chỉ đạo mới xác định API migrate từ AWA BE sang AWA Next phải chuyển logic routine vào code. Cập nhật AGENTS và kế hoạch để các session sau áp dụng nhất quán.
- `src/accounting/k020110/` và `src/app.module.ts` triển khai route calculate. Logic phân bổ, số sổ và audit dùng câu SQL có tham số qua cùng transaction; bỏ `sql/004_glctpbdk_new.sql`. Database nghiệp vụ chỉ được đọc catalog ở lượt khảo sát trước.
- `test/k020110-calculate.test.ts` kiểm tra validation và chạy integration trên PostgreSQL 18 synthetic loopback. Biên dịch test bằng TypeScript, chạy Node test runner trên JavaScript đã biên dịch. Hai test đạt, bao gồm commit, tính lại, quyền đơn vị và rollback do audit lỗi. Dữ liệu/đầu ra build thử nằm trong `.tools/` đã được Git ignore.
- Bước tiếp theo là đối soát dữ liệu đại diện đã duyệt và xử lý các route K020110 còn lại. Chưa đánh giá concurrency hoặc đối soát SQL Server.

## 2026-12-05 — Khảo sát K020110 và procedure PostgreSQL

- **Phạm vi:** hoàn tất khảo sát `PUT /k020110/calculate-allocation` và đối chiếu caller cũ với routine PostgreSQL hiện có. Theo chỉ đạo, không tìm SQL Server source/expected result.
- **Legacy API:** route trong `awa-be/config/routes.js`; policy `token-auth` + `is-log-in`. Controller yêu cầu `ma_qs`, `Detail`, parse `Detail` JSON, chỉ kiểm tra đó là array, lấy user từ auth và ép `ma_ct='PK2'`. Service gọi `transformSoCT` tuần tự một lần mỗi row, tạo `#ctpbdk`, insert các field chi tiết và gọi `Glctpbdk-New`; kết quả thành công cũ là `successful`.
- **PostgreSQL:** dùng `D:\Project\AWA\awa-next\.env.local` chỉ cho truy vấn catalog trong `BEGIN READ ONLY`; không đọc dữ liệu nghiệp vụ hoặc gọi routine. Có `dbo."Glctpbdk-New"(IN par_ma_ct citext)` và các routine Check/Del/Load/Print. New đọc staging `t$ctpbdk`; phần thân có các bước xóa `ct00` cũ theo staging/`ma_ct`, xóa và chèn lại `ctpbdk`, cập nhật `ghi_chu` từ `dmpbdk`, ghi hai bút toán đối ứng vào `ct00`, sau đó chạy `SetSoct`/`AddDmqssoct`. `SetSoct` cập nhật số trên `dmqs`; `AddDmqssoct` cập nhật hoặc thêm bảng `dmqssoct`. Procedure không trả result set.
- **Hợp đồng staging:** catalog cho thấy `dbo.ctpbdk` có 46 cột. Procedure `INSERT INTO dbo.ctpbdk SELECT * FROM t$ctpbdk` không chỉ rõ cột, nên staging cần đúng cấu trúc/thứ tự; `t$ctpbdk` phải được tạo và dùng trên cùng session/client trước `CALL`. Không tìm thấy routine hoặc migration K020110 trong `awa-next/src` hay `awa-next/sql`; hiện chỉ tồn tại trong database đã cấu hình.
- **Blocker/rủi ro:** definition có `UPDATE a AS a` không nêu schema/table đích. Truy vấn catalog read-only cho search path `{pg_catalog,dbo,tsqlcompat,public}` không tìm thấy relation tên `a` ở schema nào; procedure không có `proconfig`/search_path riêng. Do đó CALL nhiều khả năng sẽ lỗi ở câu lệnh này. Chưa thực thi routine nên chưa xác nhận runtime; cần xác định bảng đích dự kiến, không tự đoán hoặc gọi để thử. Nếu đích dự kiến là `ct00`, câu lệnh cũng thiếu điều kiện `ma_ct`; năm/kỳ lấy từ một row staging qua vòng lặp; sequence chỉ giữ ba ký tự cuối. Chưa đủ cơ sở kết luận các hành vi này đúng/sai nghiệp vụ.
- **Rủi ro API:** `JSON.parse` không được bắt lỗi; validator chỉ kiểm tra array, không validate row/field; `transformSoCT` gây truy vấn tuần tự theo từng dòng; legacy service ép các số qua `parseFloat`. Service nội suy `option.user_name` vào câu SQL audit nhưng controller không ghi đè bằng actor xác thực; service và controller đều gọi audit, kết quả lỗi audit không được xử lý đáng tin cậy. Không sao chép các hành vi này vào implementation mới.
- **Transaction/triển khai:** routine ghi nhiều bảng và gọi helper cập nhật số chứng từ; implementation mới cần staging, `CALL` và audit trong cùng transaction, dựa trên `DatabaseService.transaction`. Không suy ra CALL từ catalog là an toàn để chạy ngoài transaction.
- **Kiểm thử/kết quả:** truy vấn PostgreSQL catalog và definition thành công, chỉ đọc; không chạy typecheck/test vì không thay đổi code ứng dụng; `awa-next/src` chưa có route K020110. Chưa chạy procedure, chưa kiểm tra parity với SQL Server, chưa đối soát dữ liệu.
- **Tài liệu:** cập nhật `docs/PROGRESS.md` và file này. Không lưu credential hay thân procedure vào tài liệu.
- **Bước tiếp:** (1) xác định bảng đích của `UPDATE a AS a`, sửa/version-control procedure trước khi tích hợp; (2) implement API/repository/staging K020110 sau khi xử lý blocker, có validation và transaction đầy đủ; (3) sau đó chạy test mock và integration có dữ liệu thử phù hợp, không thực hiện SQL Server parity trừ khi người dùng yêu cầu lại.

## 2026-12-05 — Điều phối khảo sát và fixture K020125

- **Phạm vi:** chia ba nhiệm vụ theo yêu cầu: khảo sát `/k020110/calculate-allocation`, chuẩn bị fixture K020125, tìm SQL Server source/expected result.
- **Kết quả agent:** hai explore agent không khởi chạy do runtime lỗi “requested model is not supported”; không có kết quả mới và không relaunch. Bằng chứng local đã có: controller K020110 ép `ma_ct='PK2'`; service có caller `Glctpbdk-New`, nhưng input/permission/transaction/routine target chưa được xác minh đầy đủ. `STORED_PROCEDURE_INVENTORY.md` ghi caller, không chứa thân procedure; chưa tìm được SQL Server source trong khảo sát trước.
- **Fixture:** thêm `test/k020125-calculate-postgres.fixture.mjs` với procedure stubs theo signature đã xác minh để kiểm tra thứ tự, rollback và cursor cleanup; không kiểm tra tính toán nghiệp vụ. Guard chỉ chấp nhận `127.0.0.1:55434`, database `awa_k020125_synthetic_test_20261205`, role `awa_k020125_test` và env test riêng; yêu cầu database trống; không tạo/xóa database, không cleanup objects, không đọc `.env.local` và không gọi routine nghiệp vụ.
- **Kiểm thử:** Node 24 `--check` đạt; chạy khi thiếu credentials từ chối trước database access. Chưa kết nối DB hoặc chạy fixture do target disposable chưa được provision. Không có file ngoài fixture được agent thay đổi trong lượt này.
- **Giới hạn/bước tiếp:** (1) xác minh và provision target loopback allowlist trước khi chạy synthetic fixture; mỗi run cần DB mới; (2) tiếp tục khảo sát K020110 thủ công do agent lỗi; (3) yêu cầu SQL Server definitions và expected output để xác minh parity. Không coi bất kỳ phần nào trong ba nhiệm vụ là đã nghiệm thu.

## 2026-12-05 — Migrate API/procedure K020125

- **Phạm vi:** theo ưu tiên mới, chuyển `PUT /k020125/calculate` sang NestJS và gọi các PostgreSQL procedures đã có; người dùng chọn quyền `r_edit` menu `02.01.25`.
- **Thay đổi:** thêm controller/repository K020125; normalize `nam2`, giữ `tk1` bắt buộc/`tk2` tùy chọn, ép `type='KH'`; gọi `glsdkc`, `insdkc` với điều kiện cố định `gia_ton <> 3`, rồi `updateuserlog2` trong cùng transaction. Dọn cursor bằng `CLOSE ALL` và `tsqlcompat.rs_reset` trước/sau calls. Tách permission service menu dùng chung; giữ K020101 kiểm tra cùng menu/action như trước. OpenAPI và Postman đã sinh lại.
- **Hành vi/rủi ro:** transaction nguyên tử khác legacy vốn gọi tuần tự; audit lỗi giờ làm rollback thay vì bị bỏ qua. Năm không hợp lệ bị từ chối thay vì service fallback về 0. DB errors trả lỗi 503 của DatabaseService thay vì legacy `ACTION004`. Quyền chức năng là thay đổi được người dùng chọn so với legacy token/login. Routine có tác động ghi rộng lên số dư; không chạy trên dữ liệu DB cấu hình.
- **Kiểm thử:** Node 24.22.3 `npm run typecheck`, `npm run api:generate` và `npm test` đạt; 36/36 test. `git diff --check` đạt. Test procedure/HTTP dùng mock; không phải integration DB.
- **DB/source:** chỉ kiểm tra read-only chữ ký PostgreSQL và helper cursor qua `.env.local`; không gọi `glsdkc`, `insdkc` hay `updateuserlog2`, không đọc/ghi hàng nghiệp vụ. Chưa có định nghĩa SQL Server gốc để so sánh thân procedure; chưa đối chiếu kết quả trên dữ liệu đại diện.
- **File:** `src/accounting/k020125/`, `src/auth/menu-permission.service.ts`, caller K020101 permission, `test/k020125-calculate.test.ts`, `test/k020101-permission.test.ts`, `docs/api/openapi.json`, `docs/api/awa-next.postman_collection.json`, `docs/PROGRESS.md`.
- **Bước tiếp:** (1) khảo sát `/k020110/calculate-allocation` và `Glctpbdk-New`; (2) chuẩn bị DB disposable riêng để test transaction/cursor K020125; (3) lấy SQL Server routine source/expected result để đối chiếu. Không ưu tiên UAT/concurrency K020101 theo chỉ đạo hiện tại.

## 2026-12-05 — Áp migration phiên trên DB test/staging

- **Phạm vi:** người dùng yêu cầu dùng `.env.local`, xác nhận target là test/staging và chọn áp migration `003`; không mở API thu hồi phiên.
- **Kiểm tra trước:** kết nối chỉ đọc cho thấy PostgreSQL 17.11, bảng `dbo.awa_auth_sessions` tồn tại và chưa có `user_id`. Không in credential/database identity; không đọc hàng phiên hay dữ liệu nghiệp vụ.
- **Thay đổi DB:** chạy `sql/003_auth_session_user_id.sql` trong transaction, với `lock_timeout` 3 giây và `statement_timeout` 15 giây; thêm `user_id integer NULL` và index. Xác minh lại sau commit bằng transaction chỉ đọc; cột/index tồn tại đúng kiểu. Không sửa hàng nghiệp vụ.
- **Giới hạn:** chưa chạy login/logout/revoke qua ứng dụng với dữ liệu DB thật. Hết hạn được guard/check-token từ chối; hàng hết hạn không tự bị xóa. Service nội bộ không có API/caller.
- **Bước tiếp:** kiểm thử auth với tài khoản test; dùng DB/port riêng của fixture concurrency và credential test riêng (không đổi target sang `.env.local`); chọn ca K020101 trên test/staging được phê duyệt để đối chiếu kết quả mà không ghi dữ liệu nhạy cảm vào báo cáo.

## 2026-12-05 — Bắt buộc báo cáo sau mỗi request

- **Phạm vi:** quy định bàn giao cho mọi request của người dùng, không chỉ request có thay đổi code.
- **Thay đổi:** cập nhật `AGENTS.md`, `docs/WORKFLOW.md` và liên kết trong `docs/PROGRESS.md`: báo kết quả, phạm vi/file, kiểm thử, giới hạn và 1–3 việc tiếp theo; phân biệt rõ phần đã hoàn tất với phần còn chặn.
- **Kiểm thử:** chỉ thay đổi tài liệu; không cần chạy kiểm thử ứng dụng.
- **Bước tiếp:** tiếp tục các mục ưu tiên đang mở trong `PROGRESS.md`; sau mỗi request báo cáo trạng thái và bước kế tiếp theo quy tắc mới.

## 2026-12-05 — Gắn user cho phiên và thử timeout khóa K020101

- **Phạm vi:** theo quyết định người dùng, thêm khả năng thu hồi phiên theo user bằng service nội bộ; không mở endpoint quản trị. Thử timeout cho helper advisory lock K020101, không nối khóa vào workflow.
- **Thay đổi:** migration `sql/003_auth_session_user_id.sql` thêm `user_id` nullable và index; phiên mới được gắn user sau đăng nhập trong transaction. Thêm `AuthService.revokeSessionsForUser`, kiểm tra token khớp chủ phiên khi authorize/refresh; phiên cũ không backfill, tiếp tục đến hết hạn. Bổ sung helper timeout tùy chọn và fixture khóa với DB cố định, yêu cầu `AWA_PK1_TEST_PGPASSWORD`; inventory các writer PH11/CTTT30 trong `src`, chưa xác minh routine/trigger ngoài repository. Cập nhật các HTTP test mock theo trường `user_id`.
- **Kiểm thử:** Node 24.22.3: `npm run typecheck`, `npm run build`, `npm test` đạt 32/32; test lock riêng 3/3; `git diff --check` và cú pháp fixture đạt.
- **Chưa kiểm thử:** không chạy migration hay DB integration mới. Fixture khóa chỉ định database test cục bộ nhưng kết nối bị từ chối do server yêu cầu SCRAM password; không dùng credential. Không có DB auth thật hoặc đối soát nghiệp vụ/dữ liệu đại diện.
- **Rủi ro/giới hạn:** helper lock chưa được workflow dùng; inventory trong source không chứng minh coverage routine/trigger bên ngoài. Service thu hồi chưa có caller/endpoint có authorization. DB cấu hình chưa có cột `user_id`; phải áp migration trên môi trường được phê duyệt trước khi triển khai code mới.
- **Bước tiếp:** có credential cho PostgreSQL test riêng để chạy migration/fixture; lấy fixture phi nhạy cảm cùng expected results được owner duyệt để đối chiếu K020101. Thiết kế quyền cho caller quản trị trước khi mở service qua API; không đổi quyền xem đơn vị hiện tại.

## 2026-12-05 — Dọn cấu trúc tài liệu

- **Phạm vi:** chuẩn hóa tài liệu chính, lưu trữ ghi chú đã gộp và chuyển CSV kiểm kê sang `docs/generated/`; không xóa dữ liệu.
- **Thay đổi:** bổ sung ranh giới module vào `MASTER_PLAN.md`; nhập ghi chú token/đơn vị vào `ROUTES_AND_LOGIN.md`; đồng bộ P01/P03/P09; cập nhật script và liên kết CSV. Hai tài liệu nguồn được chuyển vào `docs/archive/` để giữ lịch sử.
- **Kiểm thử:** chạy script kiểm kê để xác minh đường dẫn và số dòng; thay đổi tài liệu không yêu cầu kiểm thử ứng dụng.
- **Giới hạn:** `ACTION_CANDIDATES.csv` vẫn được giữ vì chưa có xác nhận riêng để xóa; CSV là ảnh chụp tĩnh, không phải inventory runtime.

## 2026-12-05 — Giới hạn và phân trang dropdown

- **Phạm vi:** áp dụng cho 65 route `/dropdown/*` và `GET /k010600/currency`. Thêm `limit` mặc định 50/tối đa 100, offset mặc định 0/tối đa 100000, search tối đa 100 ký tự với bind parameter, trang `limit + 1` để tạo `hasMore`/`nextOffset`, và projection allowlist trước khi rows được chuyển về ứng dụng. Response giữ `data.rows`, thêm `data.pagination`.
- **Cache:** interceptor in-memory TTL 30 giây, tối đa 500 entry; key dùng hash token phiên, path và query đã chuẩn hóa, gồm filter đơn vị; chỉ cache response thành công. Không có Redis, chia sẻ đa instance hay invalidation theo dữ liệu.
- **Tài liệu/test:** cập nhật README API, OpenAPI và Postman tự sinh; test bảo đảm tham số xuất hiện duy nhất trong OpenAPI/collection và bị tắt mặc định. Điều chỉnh HTTP test theo response/pagination mới.
- **Kiểm thử:** với Node 24.22.3 trong `.tools`, `npm run typecheck`, `npm run api:generate` (bao gồm build), và `node --import tsx --test test/*.test.ts test/*.test.mjs` đạt; 29/29 test. Node 20.19.0 đang có trong PATH không tương thích ổn định với các test Nest/Fastify (một số test thoát native `3221225477`); không dùng làm kết quả nghiệm thu.
- **Giới hạn/rủi ro:** không chạy PostgreSQL integration, đối chiếu dữ liệu, benchmark hoặc frontend; field allowlist dựa trên code hiện có, chưa xác minh với schema/client. Một số SQL nguồn vẫn có `SELECT *`, dù outer query chỉ trả field allowlist. Theo quyết định hiện tại vẫn login-only và cho phép xem mọi đơn vị; `ma_dvcs` là filter, không phải authorization. Không coi đây là hoàn tất phân quyền hoặc sẵn sàng production.
- **File chính:** `src/catalog/dropdown/dropdown-query.ts`, `dropdown-response-cache.interceptor.ts`, các controller/repository dropdown, currency dropdown/repository, test `dropdown-*`, `scoped-dropdown.test.ts`, `currency-dropdown-http.test.ts`, `legacy-dropdown-scope.test.ts`, `openapi.test.ts`, `docs/api/*`, `docs/PROGRESS.md`.
- **Bước tiếp:** đối chiếu projection với schema PostgreSQL và consumer frontend; xác định policy role/đơn vị trước production; xem xét SQL/plan và hành vi cache khi dữ liệu danh mục được cập nhật.

## 2026-12-05 — Quyền và đối chiếu K020101

- Người dùng xác nhận sau chuyển đổi chỉ có `awa-next` ghi; không vận hành đồng thời cả hai backend. Vẫn cần kiểm kê mọi module `awa-next` cùng ghi PH11/CTTT30 và bảo vệ các writer đó trước khi coi khóa ứng dụng bao phủ toàn hệ thống.
- Người dùng đã bỏ tạm hoãn để thử bảo vệ đồng thời trên database test riêng. Khóa advisory giao dịch chung cho writer K020101 tuân thủ đã ngăn hai race trong fixture, tự nhả khi commit/rollback/mất kết nối; không bảo vệ writer khác không dùng khóa. Benchmark tổng hợp pool 10, 100 transaction, sleep 5 ms: 10 writer p50 21,68 → 166,92 ms, p95 144,55 → 173,68 ms; 50 writer p50 85,98 → 843,32 ms, p95 121,23 → 868,45 ms. Một lượt đo local, không đại diện production. Do tranh chấp cao, thiếu timeout mặc định và không bao phủ writer khác, giữ helper và test làm thử nghiệm, không nối khóa mặc định vào workflow.
- Thử thêm khóa theo số chứng từ + khóa chung cấp mã CTTT30: fixture đạt cho cùng số khác hoa/thường, số khác, NULL/rỗng bị từ chối, rollback, timeout và mất kết nối. Benchmark mô phỏng khác global test (pool 10, sleep 4+1 ms), 10 writer p50/p95: không khóa 34,63/174,89 ms, global 311,81/389,24 ms, khóa hẹp 156,14/171,73 ms; 50 writer lần lượt 153,69/162,72, 1.571,93/1.606,58 và 815,10/894,11 ms. Một lượt, không đại diện production. Phương án chưa nối workflow, chưa bao phủ sửa/xóa cùng chứng từ, số quyển, hóa đơn, audit, writer không tuân thủ hay mọi collation.
- Aggregate read-only DB cấu hình: không thấy nhóm `PH11.so_ct` không rỗng trùng, có một nhóm `CTTT30.stt_rec` không rỗng gồm hai dòng; không có dữ liệu PK1/ma_tt=0 để xác minh invariant CTTT30. Ít nhất 50 routine tĩnh có thao tác CTTT30, chưa bao gồm SQL động. Không tự thêm unique toàn bảng; cần xác định nguồn ghi, bất biến và đối soát nhóm trùng trước thiết kế bảo vệ chung.
- Áp dụng quyền chức năng menu `02.01.01` theo `userinfo.r_read/r_add/r_edit/r_del` cho sáu route; user ID/tên/trạng thái được kiểm tra lại, thiếu/trùng quyền bị từ chối, không tự tạo ngoại lệ admin. Theo quyết định người dùng, người có quyền chức năng đọc hoặc ghi được thao tác trên mọi đơn vị. Đây là thay đổi so với policy awa-be chỉ kiểm tra đăng nhập.
- Cảnh báo: `awa-be` action `user/update-permission` và `user/update-user` chỉ được cấu hình token/login, cùng gọi `userService.edit` cho phép cập nhật quyền, mật khẩu và cờ admin. Code repository hiện ghi qua driver SQL Server, không trực tiếp ghi PostgreSQL `awa-next`; chỉ ảnh hưởng quyền PostgreSQL nếu có đồng bộ hoặc triển khai khác. Chưa xác minh runtime, chưa sửa API quản trị ngoài phạm vi K020101; cần đánh giá/cô lập hoặc sửa trước production.
- Fixture hai connection tái hiện cùng số PH11 ở mức SQL và cùng ID CTTT30 khi chạy helper thật; rollback sạch. Chưa xác định tần suất production. Người dùng cho phép thử giải pháp khóa trên DB riêng; workflow mặc định hiện chưa được bảo vệ đồng thời.
- Đối chiếu `GLCTPK1-Post;4` và `;20` sao chép với helper trên fixture VND/USD, nhiều dòng, số thập phân, điều kiện lọc và rollback đạt; dùng shim SQL động và metadata rỗng, chưa chứng minh toàn translator/cấu hình/dữ liệu đại diện. HTTP read/write trên DB riêng kiểm tra từ chối quyền theo từng action và phạm vi hai đơn vị đạt. Build, typecheck và 27 unit test đạt.

## 2026-12-04 — Tối ưu ghi K020101 theo lô

- Kiểm tra trùng hóa đơn: chuyển từ một query mỗi dòng sang một query cho lô, dùng recursive CTE giữ thứ tự phát hiện trùng/lỗi domain và bind dữ liệu. Fixture so sánh helper cũ kiểm tra NULL, ngày, domain, injection, thứ tự lỗi và rollback; workflow HTTP đã normalize ngày toàn bộ trước khi gọi, caller nội bộ bỏ normalize có thể thấy thứ tự lỗi ngày khác.
- Ghi CT11/CT11GT: INSERT theo lô tối đa 100 dòng, giữ tham số và thứ tự. Chỉ batch với bảng thường không RLS/rule và trigger không có hoặc đúng trigger làm tròn đã xác minh thân/args/timing; cấu hình khác fallback từng dòng. Fixture 250+250 dòng so snapshot, trigger statement/WHEN và rollback đạt; test HTTP/workflow đạt.
- Benchmark local ba lần với 1.000 dòng chi tiết + 1.000 dòng thuế: 3.003 → 26 query, trung vị 1.014,15 → 110,98 ms. Chỉ đo kiểm tra trùng và ghi trên fixture tổng hợp không trigger/index, bảng hóa đơn rỗng, rollback; không gồm hạch toán/commit và không đại diện production. Script `pk1-persistence-benchmark.cjs` lưu cách đo.
- Typecheck, build và 24 unit test đạt; fixture `input-invoice-batch-compare`, `k020101-persistence-batch-integration`, `k020101-write-workflow-integration` chạy lại đạt trên DB test riêng. Chưa đo trên dữ liệu đại diện, đối soát toàn bộ routine/translator, hoàn thiện quyền chức năng/đơn vị hoặc xử lý đồng thời theo quyết định tạm hoãn.

## 2026-12-04 — Bổ sung quy tắc migrate code và API

- Mở rộng `AGENTS.md` và `CODING_RULES.md` cho code/API `awa-be`: giải thích luồng trước khi implement, chủ động đề xuất và thực hiện refactor/tối ưu có kiểm chứng, cảnh báo và sửa lỗi API cũ đã chứng minh, test và ghi tác động contract. Không tự suy đoán quy tắc nghiệp vụ chưa rõ.
- Thay đổi tài liệu; kiểm tra diff, không thay đổi code hay chạy kiểm thử ứng dụng.

## 2026-12-04 — Bổ sung quy tắc chuyển routine

- Theo yêu cầu, cập nhật `AGENTS.md` và `CODING_RULES.md`: giải thích logic routine trước implementation, cảnh báo sớm logic/lỗi và tác động, ưu tiên hiệu năng có đo lường và ghi giới hạn. Giữ yêu cầu đúng nghiệp vụ, bảo mật và giới hạn schema/locking hiện có.
- Thay đổi tài liệu; kiểm tra diff, không thay đổi code hay chạy kiểm thử ứng dụng.

## 2026-12-04 — Nối API ghi K020101 và kiểm thử

- Đăng ký POST `/k020101/add`, PUT `/k020101/update`, DELETE `/k020101/delete`, dùng guard đăng nhập, actor xác thực, chuẩn hóa input và workflow transaction; cập nhật OpenAPI/Postman. Kiểm tra ngày chứng từ đã lưu khi sửa/xóa, khác controller cũ chỉ tin request.
- Sửa NULL trường động không có nguồn trong CTGT30 để giữ kiểu cột đích; fixture numeric CTGT30/CTTT20/CTTT30 đạt. Test HTTP/PostgreSQL riêng kiểm tra auth, actor, thêm/sửa/xóa, số 10.125, thuế, kỳ khóa và rollback khi audit/hạch toán lỗi; DB cấu hình chỉ đọc metadata, mọi ghi thử trên database mới của cụm test.
- `npm run api:generate` (bao gồm build), `npm test` 24 test và năm fixture hạch toán/workflow PostgreSQL riêng đạt. Chưa so snapshot toàn routine gốc/translator, SQL Server hoặc dữ liệu đại diện; chưa nghiệm thu precision, timezone, trigger môi trường khác và đồng thời. Policy cũ chỉ kiểm tra token/phiên; chưa triển khai quyền chức năng/đơn vị, không mở production trước khi xử lý.

## 2026-12-04 — Kiểm tra kiểu số và chuẩn hóa đầu vào PK1

- Sửa projection CT00: `NULL` trong hai nhánh UNION mang kiểu cột đích, giữ nguyên NULL và xử lý được trường động numeric `sl_td2` theo metadata PK1. Fixture PostgreSQL riêng kiểm tra hạch toán và rollback đạt.
- Thêm helper chuẩn hóa đầu vào thêm/sửa: parse Detail/DetailTax, giữ chuỗi decimal, kiểm tra ngày ISO không tồn tại và dùng actor đã xác thực. Một số dữ liệu sai bị từ chối chặt hơn legacy; helper chưa nối HTTP. Từ chối option trùng có thứ tự lựa chọn không xác định.
- Build, typecheck và 23 unit test đạt. Chạy lại ba fixture PostgreSQL riêng cho trường số động, workflow thêm/sửa status 0/1 và workflow xóa; commit/rollback đạt. Chưa đối chiếu toàn workflow với routine gốc, SQL Server hoặc dữ liệu đại diện; chưa có authorization chức năng và chưa xử lý đồng thời. API ghi chưa được đăng ký.

## 2026-12-03 — Ghép workflow ghi và xóa PK1

- Chuyển cấp mã CTTT30 nhiều dòng thành dãy tăng dần, kiểm tra tràn và va chạm trước khi ghi; đây là sửa có chủ đích đối với việc routine PostgreSQL sao chép tạo mã trùng. Test database riêng kiểm tra nhiều dòng, số tiếp nối, va chạm, tràn và rollback; chưa đối chiếu SQL Server gốc hoặc xử lý đồng thời.
- Ghép use case thêm/sửa và xóa trong transaction với kiểm tra kỳ, liên kết, hạch toán và audit. Kiểm tra ngày chứng từ thực khi sửa/xóa để tránh bỏ qua kỳ khóa qua request; từ chối ngày gốc NULL. Test fixture xác nhận commit và rollback audit, chưa đối chiếu toàn procedure và dữ liệu đại diện. API ghi chưa được đăng ký, còn thiếu validation/chuẩn hóa HTTP và kiểm thử đầy đủ trạng thái hạch toán.

## 2026-12-03 — Tiếp tục các bước hạch toán PK1

- Tách `SetSoct` thành helper: so với procedure PostgreSQL sao chép, 7 tình huống giống nhau và 3 tình huống khắc phục lỗi 42804 bằng ép numeric; chưa tìm thấy định nghĩa SQL Server gốc để đối chiếu, và helper chưa nối API.
- Chuyển `updatesdkh13` và `GLCTPK1-PostCTHHD`; đối chiếu procedure gốc sao chép trong database thử riêng lần lượt 5 và 7 tình huống, gồm rollback. Chuyển kiểm tra ngày khóa, test fixture biên/NULL/bind; chưa đối chiếu múi giờ và SQL Server thật.
- Tách các nhánh tạo `CTGT30`, `CTTT20`, `CTTT30` và metadata `PostTable`, `AddDMQSSoCT`. Các fixture DB riêng đạt cho mapping, ngoại tệ và rollback; PostTable/AddDMQSSoCT được so với procedure sao chép. Các nhánh ghi sổ chưa đối chiếu toàn procedure/translator hoặc dữ liệu đại diện. Procedure `CTTT30` sao chép sinh mã trùng cho ba dòng khi dùng shim SQL động; helper từ chối ghi nhiều hơn một dòng cho đến khi xác nhận cách cấp mã.
- Tạo helper chuẩn bị các bảng staging PK1, từ chối cấu hình bảng/trường không hỗ trợ; fixture DB riêng kiểm tra NULL, trường động và hóa đơn rỗng. Đã sửa nguồn metadata trường PostTable sang `dmdm` sau khi so với schema cấu hình. Test ghép metadata → staging → CT00/CTGT30/CTTT20/CTTT30 đạt commit và rollback khi từng bảng lỗi; chưa bao gồm cấp mã, số quyển, audit, xóa dữ liệu cũ, đối chiếu translator cho ngày rỗng hoặc dữ liệu đại diện.
- Build, typecheck và 20 unit test đạt; các fixture được tạo trong PostgreSQL test riêng. Không ghi database cấu hình; chỉ đọc metadata và định nghĩa routine.
- Các helper vẫn chưa ghép vào API: cần hoàn thiện staging, post toàn bộ, kiểm thử nguyên tử và so snapshot. Đồng thời/locking vẫn tạm hoãn theo quyết định dự án.

## 2026-12-03 — Tiếp tục K020101

- Thử đối chiếu nhánh `SetSoct`: trên fixture theo metadata nguồn, `dmqs.so_ct` là numeric còn tham số procedure là domain citext; nhánh gán trực tiếp báo lỗi PostgreSQL `42804`. Chưa giữ bản chuyển khác hành vi hoặc gọi procedure trên dữ liệu nguồn; cần tiếp tục xác định contract và sửa/đối chiếu nhánh này trước khi nối API ghi.
- Tách helper ghi master, chi tiết, thuế vào transaction của caller; kiểm tra đúng một master được cập nhật, giữ hành vi không xóa chi tiết khi mảng rỗng. Fixture PostgreSQL riêng xác nhận commit, rollback khi lỗi và dữ liệu SQL đầu vào được bind. Caller phải validate và chuẩn hóa đầu vào trước khi sử dụng.
- Chuyển nhánh mặc định `CheckEditVoucher`; đối chiếu procedure gốc trong fixture riêng đạt 8 tình huống. Chuyển `deletesdkh13`, `deleteton13`; so với procedure gốc lần lượt 5 và 4 tình huống, có rollback. Trường hợp nhiều nhóm tồn kho cùng khớp sau COALESCE còn phụ thuộc UPDATE FROM không xác định của routine gốc.
- Chuyển bước phân nhóm nợ/có trong `GLCTPK1-Post;2`; test PostgreSQL so với các câu SQL tham chiếu đạt, chưa đối chiếu toàn procedure. Các helper chưa nối API ghi; còn số phiếu, các bước post khác, kiểm tra transaction và audit đầy đủ.
- Tiếp tục tách cấp mã PK1 (`GetSttRec`), ghi CT00 và sao lưu/xóa bảng nguồn cùng bảng báo cáo. Kiểm thử fixture riêng đạt; cấp mã so với routine sao chép dùng shim SQL động, sao lưu so metadata với `getmergefields`, CT00 và xóa bảng báo cáo chưa đối chiếu toàn routine gốc. Chưa nối các helper vào API. Cấp mã dùng `RETURNING` thay `lastval`, cần đối chiếu trường hợp trigger tác động sequence.
- `npm run typecheck`, build và 20 unit test đạt; các script `k020101-persistence-integration.cjs`, `voucher-edit-check-compare.cjs`, `customer-balance-compare.cjs`, `stock-balance-compare.cjs`, `pk1-classification-integration.cjs` chạy trên database thử riêng. PostgreSQL phục hồi sau lần dừng trước và được giữ chạy cho test; không ghi DB cấu hình. Chưa đối chiếu dữ liệu đại diện hoặc đồng thời.

## 2026-12-02 — Bắt đầu K020101

- Chuyển ba API đọc master/detail/get PK1, theo cấu hình view và thứ tự `dmct`, dùng tham số và từ chối cấu hình SQL không hỗ trợ; cập nhật OpenAPI và Postman.
- Typecheck, build, 20 unit test và integration HTTP/PostgreSQL với database fixture riêng đạt; test lọc, xác thực, chi tiết thuế và cấu hình lỗi. Chưa đối chiếu đầu ra với `LoadVoucher` thật hoặc dữ liệu đại diện; numeric chuyển sang number theo contract cũ, có thể mất precision.
- Thêm/sửa/xóa chưa được chuyển: `GLCTPK1-Post` và `DeleteVoucher` có nhiều routine lồng và tác động tới hạch toán; xem `K020101_WRITE_ANALYSIS.md`. Tiếp theo cần chuyển và đối chiếu các bước này cùng transaction, audit và rollback trước khi mở luồng ghi.
- Đã tách kiểm tra trùng hóa đơn đầu vào `CheckExistsHDVao` thành helper chưa nối vào API ghi; so sánh với routine gốc sao chép trong database thử ở bảy tình huống. Helper vẫn dùng hàm tương thích ngày `tsqlcompat.str_to_datetime`; chưa đối chiếu dữ liệu đại diện và đồng thời.

## 2026-12-02 — Rà soát procedure giả trong test tích hợp

- Đã bỏ sáu định nghĩa procedure fixture không còn caller tại `unit-crud-integration.cjs` và `currency-crud-integration.cjs`: getdmct, updateoption, updateuserlog2 và checkdeletelistid. Giữ trigger fixture để mô phỏng lỗi audit và kiểm tra rollback.
- Build, 20 unit test và hai integration test unit/currency chạy thành công; integration test dùng database thử mới trong cluster local.
- Đối chiếu `updateoption`/`updateoptions` bằng procedure gốc sao chép vào database fixture: năm tình huống TT133, TT200, QD48, mau2 và không khớp cho cùng snapshot trên 10 bảng. Shim chỉ mô phỏng dispatch T-SQL, chưa kiểm chứng translator gốc, NULL, bản ghi trùng hay dữ liệu đại diện. Script đối chiếu có chủ đích tạo bản sao procedure trong database test, không phải dependency của ứng dụng.
- `dbo.split` còn được gọi trong rename-search. Thử thay hai vị trí nhưng chưa giữ thay đổi vì thứ tự không được SQL bảo đảm và cần thêm bằng chứng đối chiếu hành vi; function qua view và cấu hình động chưa được migrate toàn diện.

## 2026-12-02 — Hoàn thiện bảy caller procedure

- **Phạm vi:** chuyển `getdmct`, `CACTPT1-InitTt`, `updateoption`/nhánh `updateoptions`, `updateuserlog2`, `checkdeletelistid`, `changelistid`, `change_ma_dvcs` tại caller đã migrate. Helper mới ở `src/system/` và `src/catalog/shared/`; cập nhật các repository, fixture và test tương ứng.
- **Review:** tái hiện thứ tự metadata/UPDATE đổi mã; đối chiếu metadata thực dmqs 138 và dmdvcs 273 cặp, search 21/31 mapping theo thứ tự. Bổ sung tính ngày đến hạn trước filter. Chặn mã đổi tương đương theo `citext` bằng HTTP 400 để tránh tự xóa bản ghi.
- **Kiểm thử:** `npm run typecheck`, `npm run build`, `npm test` (20 test) đạt. Chạy 10 script integration với các database mới trên PostgreSQL thử riêng: allocation, audit-option, check-delete-list-id, payment-voucher, rename-list, rename-search, rename-full, unit-crud, currency-crud, auth đều đạt. Kiểm tra HTTP, commit, rollback khi audit/trigger/search lỗi và dữ liệu giả; không ghi DB cấu hình.
- **Giới hạn / tiếp theo:** chưa đối chiếu toàn bộ tác dụng phụ đổi mã với procedure thật trên dữ liệu đại diện; TT133/TT200/QD48 chưa được so với routine lồng thật. Search vẫn dùng `dbo.split`, `sys`/`tsqlcompat` metadata; thứ tự không có ORDER BY trong SQL cũ không đảm bảo xuyên planner/phiên bản. Callback động hoặc cấu hình search lạ bị từ chối và rollback. Cần kiểm thử trong môi trường được phép và xác nhận nghiệp vụ trước production; giữ tạm hoãn thay đổi concurrency/locking.
- **Môi trường thử:** sau kiểm thử, `pg_ctl stop -m fast -t 10` hết thời gian chờ; chưa xác nhận cụm thử đã dừng, không ép dừng tiến trình. Các database fixture được giữ lại.

## 2026-12-01 — Chuyển đọc tham số hệ thống

- **Phạm vi:** chuyển nhánh mặc định `getoptions` vào `src/system/administration.repository.ts`, giữ cột, thứ tự, domain và ưu tiên giá trị user/đơn vị/mặc định. Đọc thêm định nghĩa thanh toán và phụ thuộc các routine đổi mã/xóa; chưa chuyển các routine đó.
- **Kiểm thử:** typecheck, build, 16 test và integration PostgreSQL riêng đạt; fixture kiểm tra override user, đơn vị, mặc định và mã đơn vị vượt domain. So sánh với routine thật trong transaction rollback cho user/đơn vị thử khớp 200 dòng, không in dữ liệu.
- **Giới hạn / tiếp theo:** chưa đối chiếu trùng khóa userpro hoặc dữ liệu đại diện có override; còn 7 routine trực tiếp. Với thanh toán cần xác nhận cột, kiểu, NULL và LIKE; với đổi mã/xóa/audit phải đối chiếu metadata và các routine lồng trước khi chuyển. Cụm thử riêng được khởi động phục vụ integration.
- **Môi trường thử:** yêu cầu dừng cụm thử bằng `pg_ctl stop -m fast -t 10` hết thời gian chờ; chưa xác nhận đã dừng và không ép dừng tiến trình.

## 2026-12-01 — Chuyển dropdown phân bổ

- **Phạm vi:** chuyển sáu nhánh `dmdtpbck` và logic lọc `inlist2` được sử dụng vào `src/catalog/dropdown/procedural-dropdown.repository.ts`; giữ numeric chọn nhánh, wildcard/prefix, xử lý rỗng/NULL và các cột kết quả. Nhánh thanh toán vẫn dùng procedure và rollback.
- **Kiểm thử:** typecheck, build và 16 test đạt. Trên PostgreSQL cấu hình chỉ đọc dữ liệu đầu vào giả: so sánh 80 tổ hợp filter với `inlist2` thật và 11 tổ hợp chọn nhánh đều khớp. Integration PostgreSQL riêng kiểm tra sáu nhánh, input sai, wildcard, filter rỗng, NULL, status và auth đạt. Không ghi DB cấu hình.
- **Giới hạn / tiếp theo:** chưa đối chiếu đầy đủ collation, dữ liệu đại diện hay toàn bộ edge case với procedure thật; tiếp tục điều tra `getoptions` và các routine còn lại. Các fixture database được giữ trong cụm thử riêng.
- **Môi trường thử:** `pg_ctl stop -m fast -t 10` hết thời gian chờ; chưa xác nhận cụm thử đã dừng, không ép dừng tiến trình.

## 2026-12-01 — Tiếp tục chuyển routine tỷ giá

- **Phạm vi:** đọc định nghĩa `getrates`, helper ngày, `getdmct`, `dmdtpbck`, `inlist2` và metadata cột; chuyển logic `getrates` vào `src/system/get-rates.ts`, bao gồm numeric(19,12), mặc định 1 và thời điểm làm tròn xuống phút theo cách format/parse của routine. Không thay schema hoặc ghi DB cấu hình.
- **Kiểm thử:** typecheck, build và 16 test đạt; integration PostgreSQL 18 riêng kiểm tra lịch sử nhiều dòng, lọc không phân biệt hoa thường, thứ tự, user không có log và filter rỗng; test auth/tỷ giá kiểm tra tỷ giá quá khứ/tương lai, NULL và không có dòng. Các database fixture được tạo mới trong cụm thử localhost.
- **Giới hạn / tiếp theo:** chưa so sánh tỷ giá với routine thật trên dữ liệu đại diện, biên phút hoặc locale; chưa chạy integration với procedure thật. Chuyển tiếp `dmdtpbck` sau khi kiểm thử semantics ép kiểu và `inlist2`, rồi xử lý các routine có tác dụng phụ rộng. Xem `ROUTINE_MIGRATION.md`.
- **Môi trường thử:** đã yêu cầu dừng cụm PostgreSQL riêng sau test nhưng lệnh dừng còn chờ, chưa xác nhận cụm đã dừng. Các database fixture mới được giữ lại.

## 2026-12-01 — Bắt đầu chuyển logic routine vào code

- **Phạm vi:** kiểm kê routine được `src` gọi, đọc định nghĩa PostgreSQL từ catalog; chuyển nhánh `smusernk` loại 3 của K010430 thành truy vấn trong `src/system/administration.repository.ts`. Cập nhật fixture `scripts/unit-crud-integration.cjs` và tạo `docs/ROUTINE_MIGRATION.md`.
- **Kiểm thử:** `npm run typecheck`, `npm run build`, `npm test` ngoài sandbox đạt (16 test); so sánh routine thật và truy vấn mới cho user thử không tồn tại trong transaction rollback: cả hai trả 0 dòng. Test integration fixture được cập nhật nhưng chưa chạy lại vì cụm DB thử đang dừng.
- **Giới hạn / tiếp theo:** chưa đối chiếu kết quả có dữ liệu và chưa chuyển các routine còn lại; rà đầy đủ routine lồng, tác dụng phụ, contract và test DB thử tách biệt trước khi thay từng luồng. Không xử lý race condition/locking theo quyết định hiện hành.

## 2026-12-01 — Rà soát tiến độ

- **Phạm vi:** đối chiếu Git, kế hoạch, tiến độ và lệnh kiểm tra hiện có; không thay đổi nghiệp vụ hoặc database. Branch `master` tại `bf5ce41`, workspace sạch trước khi cập nhật tài liệu.
- **Kiểm tra:** dùng Node cục bộ và `npm.cmd`; `npm run typecheck` và `npm run build` đạt. `npm test` thất bại khi nạp `tsx` vì `uv_os_get_passwd` trả `ENOMEM` trong sandbox, trước khi chạy các test; chưa kết luận lỗi nghiệp vụ. PowerShell chặn `npm.ps1`, dùng `npm.cmd` thay thế.
- **Giới hạn / tiếp theo:** chạy lại test trong môi trường phù hợp; ưu tiên xác minh môi trường auth, thiết kế thu hồi phiên theo user và quyền chức năng/đơn vị, rồi tiếp tục từng luồng nghiệp vụ và kiểm thử routine thật trên DB thử được phép. Nhánh DM vẫn tạm hoãn theo quyết định đã ghi.

## 2026-11-30 — Tạm hoãn datasource DM

- **Quyết định:** người dùng xác nhận tạm thời ghi nhận nhánh `DM` của `GET /k010149/system-parameters`; nhánh này vẫn trả HTTP 503 và chưa được coi là hoàn thành.
- **Bước tiếp:** khi triển khai lại, xác định cột mã/tên, điều kiện lọc và thứ tự của từng nguồn trong `inputmask`, rồi bổ sung truy vấn và kiểm thử. Không thay đổi code hoặc database; không cần chạy test cho cập nhật tài liệu này.

## 2026-11-30 — Tiếp tục toàn bộ K01

- **Phạm vi:** nối 30 route còn lại theo kiểm kê: `K012010`, `K010101`, `K010125`, `K010129`, `K010133`, `K010149`, `K010301`, `K010430`; OpenAPI hiện có đủ 51 route K01 tường minh của backend cũ. Bổ sung validate, truy vấn tham số, transaction, kiểm tra số dòng và audit cho luồng tương ứng.
- **File:** controller/repository quyển chứng từ, cấu hình chứng từ, phương pháp, quản trị; `app.module.ts`, integration script, test OpenAPI, OpenAPI/Postman và tiến độ.
- **Kiểm thử:** `npm run api:generate`, `npm run typecheck`, `npm test` (16 test đạt); integration PostgreSQL 18 riêng kiểm thử CRUD quyển chứng từ, đổi mã, khóa dữ liệu và cập nhật nhiều dòng, audit/rollback, ba danh mục, cấu hình và lịch sử bằng procedure giả. Metadata schema/procedure và cấu trúc datasource DM được đọc trên DB cấu hình; không ghi DB cấu hình.
- **Giới hạn / bước tiếp:** `K010149/system-parameters` loại `DM` trả 503 vì các inputmask cấu hình là tên nguồn, không có procedure cùng tên trong PostgreSQL; cần xác nhận hợp đồng cột/filter của datasource rồi triển khai. Chưa nghiệm thu routine thật, dữ liệu đại diện, quyền chức năng, đồng thời hay precision; route tồn tại không đồng nghĩa toàn bộ hành vi đã hoàn thành. Tiếp tục với nhánh DM và kiểm thử procedure thật trên môi trường được phép.

## 2026-11-30 — Nhóm Postman theo domain

- **Phạm vi:** nhóm mã route dạng `k` và sáu chữ số theo hai cấp domain/chức năng, ví dụ `K01 > K012050`; các nhóm khác giữ một cấp theo tiền tố route.
- **File:** bộ sinh collection, kiểm thử OpenAPI/Postman, collection và tài liệu tiến độ.
- **Kiểm thử:** sinh lại API, typecheck và bộ test dự án; kiểm tra phân cấp, endpoint xuất hiện đúng một lần và workflow token. Không cần kiểm thử DB.
- **Bước tiếp:** tiếp tục migrate các domain còn lại; collection tự áp dụng quy tắc nhóm khi sinh lại.

## 2026-11-30 — Nhóm endpoint trong Postman

- **Phạm vi:** sinh collection theo thư mục là tiền tố route, bao gồm `dropdown`, `system` và từng mã chức năng; giữ request, biến collection và script token.
- **File:** `scripts/generate-openapi.cjs`, `test/openapi.test.ts`, Postman collection và tài liệu tiến độ.
- **Kiểm thử:** `npm run api:generate`, `npm run typecheck`, `npm test`; kiểm tra từng endpoint thuộc đúng thư mục và xuất hiện đúng một lần, cùng workflow token. Không cần kiểm thử DB.
- **Bước tiếp:** tiếp tục migrate các luồng nghiệp vụ và cập nhật collection bằng lệnh sinh API.

## 2026-11-30 — Năm tài chính, kỳ mở sổ và cấu hình hệ thống

- **Phạm vi:** GET/PUT `/k010115/financial-year` và `/k010117/openning-period`; PUT `/system/system-parameter`, `/system/system-var`, `/system/display-controls-by-dmctct`, `/system/value-template-by-dmct`. Dùng xác thực, tham số SQL và transaction cho cập nhật; kỳ mở sổ yêu cầu ngày kỳ để tính năm của ngày đầu năm.
- **File:** controller/repository trong `src/system`, `src/app.module.ts`, `scripts/unit-crud-integration.cjs`, OpenAPI/Postman, tiến độ và nhật ký.
- **Kiểm thử:** `npm run api:generate`, `npm run typecheck`, `npm test` (16 test đạt); integration PostgreSQL 18 cục bộ riêng kiểm tra xác thực, ngày, năm/kỳ, rollback nhiều dòng, tham số, biến, ánh xạ form và mẫu chứng từ. Đọc metadata bảng trên DB cấu hình, không ghi dữ liệu DB đó.
- **Giới hạn / bước tiếp:** chưa đối chiếu dữ liệu đại diện hoặc quy tắc năm/kỳ, múi giờ và năm nhuận; tính ngày hiện dùng múi giờ local của process theo cách cũ. Cập nhật kỳ yêu cầu `ngay_ky1` vì không thể tính năm thiếu ngày này, dù tài liệu cũ ghi optional. Chưa có phân quyền chức năng. Tiếp tục migrate lát cắt kế tiếp và nghiệm thu quy tắc trong môi trường được phép.

## 2026-11-30 — Đổi mã đơn vị và danh mục tỷ giá

- **Phạm vi:** `PUT /k012051/replace-unit` gọi procedure PostgreSQL; thêm danh sách, xem, tạo, sửa, xóa `k010600/exchange-rate` theo mã và ngày, xác thực, validation, transaction và kiểm tra số dòng. Input tỷ giá dạng chuỗi được bind trực tiếp; response numeric chuyển sang number theo luồng cũ.
- **File:** controller/repository tỷ giá mới, module, controller/repository đơn vị, hai script integration, OpenAPI/Postman và tiến độ.
- **Kiểm thử:** `npm run api:generate`, `npm run typecheck`, `npm test` (16 test đạt); hai script integration trên PostgreSQL 18 cục bộ riêng kiểm tra đổi mã và rollback với procedure giả; CRUD tỷ giá, thập phân, mã trùng và rollback khi nhiều dòng cùng ngày. Không ghi DB cấu hình.
- **Giới hạn / bước tiếp:** chưa chạy procedure đổi mã thật, có thể tác động nhiều bảng; chưa kiểm tra đồng thời, dữ liệu đại diện hoặc múi giờ. Tỷ giá đọc chuyển JS number có thể mất precision; khi tạo thiếu tỷ giá hiện dùng 0 vì PostgreSQL không nhận chuỗi rỗng làm numeric, cần xác nhận nghiệp vụ. Điều kiện ngày theo giờ local process như luồng cũ. Tiếp tục kiểm thử procedure thật trong môi trường được phép và migrate danh mục tiếp theo.

## 2026-11-30 — CRUD danh mục đơn vị

- **Phạm vi:** GET, POST, PUT, DELETE `/k012051/unit`; xác thực, validation, user từ token, kiểm tra trùng, xóa kiểm tra phụ thuộc và ghi audit trong cùng transaction. Thêm/sửa không có audit riêng theo luồng cũ.
- **File:** `src/catalog/unit/unit.controller.ts`, `unit.repository.ts`, `scripts/unit-crud-integration.cjs`, OpenAPI/Postman và tài liệu tiến độ; giữ các thay đổi đã có.
- **Kiểm thử:** `npm run api:generate`, `npm run typecheck`, `npm test` (16 test đạt); `scripts/unit-crud-integration.cjs` trên PostgreSQL 18 cục bộ riêng đạt: thành công, mã trùng, validation, user giả mạo, xóa bị chặn, cursor không hợp lệ và rollback khi audit lỗi. Metadata cột/default được đọc trên database cấu hình, không ghi dữ liệu vào đó.
- **Giới hạn / bước tiếp:** procedure kiểm tra và audit trong test là fixture; chưa kiểm tra procedure thật, đồng thời hoặc dữ liệu đại diện. Kiểm tra trùng chưa được tuần tự hóa; yêu cầu hoãn constraint/locking vẫn áp dụng. Route đổi mã `/k012051/replace-unit` ngoài phạm vi CRUD này, procedure `dbo.change_ma_dvcs` tồn tại nhưng chưa được kiểm thử hoặc chuyển; cần đánh giá tác động trước khi triển khai.

## 2026-11-30 — CRUD danh mục tiền tệ

- **Phạm vi:** thêm GET, POST, PUT, DELETE `/k012050/currency`; xác thực user, kiểm tra dữ liệu, dùng thông tin user đã xác thực, tạo tỷ giá mặc định, kiểm tra phụ thuộc và ghi audit xóa trong transaction. Thêm/sửa không ghi audit riêng theo luồng cũ.
- **File:** controller/repository tiền tệ, auth service, script integration PostgreSQL, OpenAPI và Postman; giữ nguyên các thay đổi đang có.
- **Kiểm thử:** typecheck, build và sinh tài liệu; PostgreSQL 18 cục bộ riêng kiểm tra HTTP, bản ghi tỷ giá, mã trùng, cập nhật, xóa bị chặn, lỗi tạo tỷ giá và lỗi audit đều rollback; test dùng procedure fixture, không ghi DB cấu hình. Bộ test dự án được chạy riêng.
- **Giới hạn / bước tiếp:** chưa kiểm thử procedure thực, dữ liệu đại diện hay đồng thời; kiểm tra trùng chưa được tuần tự hóa, cần giải quyết constraint/locking trước production. Tiếp tục migrate lát cắt danh mục kế tiếp và kiểm thử procedure trên môi trường được phép.

## 2026-11-30 — Bỏ giới hạn dropdown theo đơn vị được gán

- **Chỉ đạo:** bỏ việc lọc/phân quyền theo đơn vị trên các dropdown còn lại; người dùng xác nhận giữ `ma_dvcs` do client truyền làm filter khi route hỗ trợ. Giữ xác thực JWT, phiên và trạng thái user.
- **Thay đổi:** bỏ guard/filter theo đơn vị được gán và điều kiện admin-only ở dropdown; bốn dropdown danh sách cũng không tự lọc. Giữ validation, filter client, tham số procedure và rollback; cập nhật OpenAPI, test HTTP/integration và tài liệu.
- **Kiểm thử:** build/sinh API, typecheck và 16 test đạt; PostgreSQL 18 riêng `awa_auth_test92879` xác nhận user thường xem dữ liệu nhiều đơn vị, `ma_dvcs` do client chọn lọc kết quả và procedure giả vẫn rollback. Không ghi database cấu hình.
- **Giới hạn / bước tiếp:** dropdown có thể trả dữ liệu nhiều đơn vị và `SELECT *`, kể cả thông tin nhân viên; cần rà quyền chức năng, dữ liệu nhạy cảm và hiệu năng trước production. Chưa kiểm thử hai procedure thật.

## 2026-11-30 — Bỏ phân quyền cho 27 dropdown không có đơn vị

- **Chỉ đạo / phạm vi:** 27 dropdown trong nhóm 33 route trước đó không có cột đơn vị không áp dụng phân quyền đơn vị hoặc admin; vẫn yêu cầu user và phiên hợp lệ. Giữ lọc bốn route có cột đơn vị và ngoại lệ hai route danh mục đơn vị. Không thay chính sách admin-only của các view thiếu đơn vị thuộc 32 route khác.
- **Thay đổi:** guard chỉ lấy scope cho bốn route có phân quyền; repository từ chối truy vấn scoped nếu thiếu scope. Cập nhật metadata OpenAPI, test, script integration và tài liệu.
- **Kiểm thử:** build/sinh API, typecheck và 16 test đạt; PostgreSQL 18 riêng `awa_auth_test92878` xác nhận user thường gọi được dropdown nhân viên/tiền tệ, bốn route vẫn lọc đơn vị, admin và user rỗng. Không ghi DB cấu hình; cụm thử đã dừng.
- **Giới hạn / tiếp theo:** các route không phân quyền vẫn có thể trả `SELECT *`, gồm dữ liệu nhân viên; quyền chức năng, độ nhạy của trường và giới hạn dữ liệu cần được rà trước production. Hai procedure thật chưa được kiểm thử.

## 2026-11-30 — Phạm vi đơn vị cho 33 dropdown trước đó

- **Phạm vi:** rà metadata 33 route dropdown đã có; bốn route `materials`, `lots`, `get-dmhd`, `get-dmcc` lọc đúng đơn vị từ DB. Hai route danh mục đơn vị giữ ngoại lệ xem tất cả; 27 route còn lại không chứng minh được phạm vi đơn vị theo metadata nên từ chối user thường và cho admin truy cập.
- **File:** guard dropdown mới, controller, simple repository, module, test HTTP/OpenAPI, script integration, OpenAPI/Postman và tài liệu phạm vi/tiến độ. Không thay schema hay dữ liệu DB cấu hình.
- **Kiểm thử:** build, typecheck, sinh API và 16 test đạt; PostgreSQL 18 riêng `awa_auth_test92877` kiểm tra bốn route theo đơn vị, user rỗng, chéo đơn vị, tiền tố, ngoại lệ danh mục đơn vị và admin. Test đầu `92876` sai khi khẳng định output kho có cột đơn vị không được select; sửa test theo mã kho rồi test `92877` đạt. Đọc metadata cột và EXPLAIN bốn truy vấn phân quyền trên DB cấu hình, không đọc dữ liệu nghiệp vụ. Cụm thử đã dừng.
- **Giới hạn:** 27 route admin-only bao gồm danh mục có thể là dùng chung; user thường có thể bị chặn so với trước. Chưa kiểm thử procedure thật, phân quyền chức năng, tải hoặc dữ liệu đại diện; hai route tiền tệ ngoài `/dropdown/` không thuộc phạm vi thay đổi này.
- **Bước tiếp:** xác nhận và triển khai quyền chức năng/nhóm danh mục dùng chung; kiểm thử hai procedure thật trên môi trường thử được phép, và đánh giá các trường nhạy cảm trong `SELECT *`.

## 2026-11-29 — Nhóm source catalog theo tính năng

- **Phạm vi:** chuyển source catalog vào các thư mục `currency/`, `unit/`, `dropdown/` và `shared/`; cập nhật import và hướng dẫn tổ chức, không chủ ý thay đổi route, SQL hoặc phân quyền.
- **File:** `src/catalog/`, `src/app.module.ts`, `docs/archive/ARCHITECTURE_MIGRATION.md` và bảng tiến độ.
- **Kiểm thử:** typecheck, build và 15 test đạt; test OpenAPI xác nhận các route thực tế khớp tài liệu. Không chạy lại integration database vì chỉ di chuyển source và sửa import.
- **Giới hạn / bước tiếp:** hai controller và repository dropdown vẫn chứa nhiều nhóm nghiệp vụ; tách theo nhóm khi tiếp tục mở rộng, kèm test và giữ hợp đồng. Quyền đơn vị và các rủi ro khác giữ như `DROPDOWN_SCOPE.md`.

## 2026-11-29 — 32 dropdown còn lại và phạm vi đơn vị

- **Phạm vi:** thêm 32 route dropdown còn lại, gồm lọc danh mục, nhánh form và hai procedure dùng cursor. Bảng kiểm kê hiện 65/65 route đã nối. Người dùng xác nhận user thường chỉ xem đơn vị được gán, admin xem tất cả; bỏ qua trường không có trong schema theo chỉ đạo trước.
- **Thiết kế:** `DROPDOWN_SCOPE.md` mô tả lấy quyền từ DB, so khớp chính xác mã đơn vị và từ chối user thường khi view không có cột đơn vị. Hai procedure dùng transaction và rollback sau khi fetch; rollback lỗi trả 503. Không sửa schema DB cấu hình.
- **File:** auth service/repository, database service, scoped/procedural dropdown controller/repository, test HTTP/OpenAPI, script integration, OpenAPI/Postman, kiểm kê và tài liệu.
- **Kiểm thử:** typecheck, build và 15 test đạt; test OpenAPI khẳng định 65 route có mặt. PostgreSQL 18 riêng `awa_auth_test92875` kiểm tra user/admin, đơn vị rỗng, trùng tiền tố, truy cập chéo, các nhánh form, hai procedure giả và rollback thay đổi fixture. Đọc metadata hai procedure thật; EXPLAIN các truy vấn mẫu trên DB cấu hình đạt, không gọi procedure thật hoặc ghi DB đó.
- **Giới hạn:** route có mặt không đồng nghĩa nghiệm thu production; chưa chạy procedure thật, test tải, precision hoặc đối chiếu dữ liệu. User thường không dùng được các view thiếu cột đơn vị; 33 dropdown trước session này chưa áp dụng quyết định phạm vi mới. Rủi ro SELECT * và phân quyền chức năng còn tồn tại.
- **Bước tiếp:** rà quyền và phạm vi của 33 route trước đó, xác định giải pháp cho view không có đơn vị, rồi kiểm thử procedure thật trên môi trường thử được phép và rà hiệu năng.

## 2026-11-29 — Bỏ qua cột thiếu và thêm dropdown

- **Phạm vi:** theo chỉ đạo người dùng bỏ qua trường không có, thêm `get-dmnhomcc` bỏ qua filter `loai_nh` thiếu trong DB cấu hình; thêm `lotgroups-by-loai-nh` và `get-dmtktggs`, bảo vệ bằng guard, validate input và bind giá trị. Có 33/65 dropdown đã nối; 32 route còn lại chưa chuyển.
- **Kiểm thử:** `npm run api:generate`, typecheck, build và 14 test đạt; PostgreSQL 18 riêng `awa_auth_test92869` xác nhận không lọc nhóm công cụ, lọc nhóm lô, nhánh form và status của danh mục chênh lệch. EXPLAIN ba truy vấn đạt trên DB cấu hình, không đọc dữ liệu nghiệp vụ; cụm thử đã dừng. Test OpenAPI ban đầu thất bại do kiểm tra URL chưa tính query bắt buộc, sau khi sửa đã đạt.
- **File:** dropdown controller, repository, test HTTP/OpenAPI, script integration, OpenAPI/Postman, kiểm kê và tiến độ.
- **Giới hạn / bước tiếp:** `loai_nh` bị bỏ qua làm phạm vi kết quả rộng hơn; phân quyền chức năng, test tải và 32 route còn lại chưa hoàn thành. Tiếp tục khảo sát filter và procedure các route còn lại.

## 2026-11-29 — Dropdown hợp đồng, công cụ và nhóm phí/thuế

- **Phạm vi:** tiếp tục yêu cầu hoàn thành dropdown; thêm `get-dmhd`, `get-dmcc`, `get-dmnhphi`, `get-dmnhthue`, kiểm tra input, bind filter và bảo vệ bằng guard. Đã nối 30/65 dropdown; 35 route còn lại chưa hoàn tất.
- **File:** dropdown controller, hai repository, test HTTP, script integration, OpenAPI/Postman, kiểm kê và tiến độ.
- **Kiểm thử:** `npm run api:generate`, typecheck, build và 14 test đạt; PostgreSQL 18 riêng `awa_auth_test92868` kiểm tra bốn route với fixture. EXPLAIN bốn truy vấn đạt trên DB cấu hình; không đọc dữ liệu nghiệp vụ hoặc ghi DB cấu hình. Cụm thử đã dừng.
- **Vướng mắc:** EXPLAIN `get-dmnhomcc` có filter thất bại; metadata xác nhận bảng cấu hình không có cột `loai_nh` mà service cũ dùng. Không công bố route này và không đoán thay thế; còn 34 route khác cần khảo sát và triển khai.
- **Giới hạn / bước tiếp:** chưa có phân quyền chức năng, test tải hoặc xác nhận precision; tiếp tục kiểm tra các route còn lại, đặc biệt phạm vi đơn vị và procedure, đồng thời xác định quy tắc lọc nhóm công cụ.

## 2026-11-29 — Kiểm kê và mở rộng dropdown

- **Phạm vi:** theo yêu cầu hoàn thành toàn bộ dropdown, kiểm kê 65 route tường minh; thêm 21 route truy vấn trực tiếp vào controller/repository, nâng số route đã nối lên 26. Còn 39 route cần chuyển, gồm filter, nhánh biểu mẫu và procedure; xem `docs/DROPDOWN_INVENTORY.md`. Không coi yêu cầu đã hoàn tất.
- **File:** dropdown controller, `simple-dropdown.repository.ts`, module, test HTTP, script integration, OpenAPI/Postman, kiểm kê và bảng tiến độ. Query tĩnh được chọn theo route, có guard user hoạt động; chuyển numeric theo từng service khi cần.
- **Kiểm thử:** `npm run api:generate`, typecheck, build và 13 test đạt; PostgreSQL 18 riêng `awa_auth_test92867` với fixture kiểm tra 21 route mới, filter tài khoản/kho và numeric của ba view. EXPLAIN của 20 bảng/view tương ứng đạt trên DB cấu hình, không đọc dữ liệu nghiệp vụ hay ghi DB đó.
- **Giới hạn:** nhiều route trả `SELECT *` và không giới hạn số dòng; view nhân viên có thể chứa dữ liệu nhạy cảm. Chưa có phân quyền chức năng/đơn vị, test tải hay xác nhận precision numeric. Không triển khai hoặc mở cho production.
- **Bước tiếp:** tiếp tục lần theo 39 route chưa chuyển, đặc biệt filter đơn vị, logic form và procedure; bổ sung test theo từng nhóm.

## 2026-11-29 — Dropdown nhóm khách hàng và khoản phí

- **Phạm vi:** thêm `GET /dropdown/get-dmnhkh` và `GET /dropdown/get-dmphi` với guard user hoạt động; bind `loai_nh` và `ma_phi`, giới hạn và validate input. Loại nhóm số nguyên không hợp lệ hoặc mã quá dài trả HTTP 400; DB lỗi trả 503. Chuyển các numeric nhóm khách hàng sang number như service hiện hữu.
- **File:** dropdown controller, `group-and-expense.repository.ts`, module, test HTTP, script integration, OpenAPI/Postman và tài liệu.
- **Kiểm thử:** `npm run api:generate`, typecheck, build và 12 test đạt; test mock bao gồm không token, không lọc, lọc, injection, input sai và lỗi DB. PostgreSQL 18 riêng `awa_auth_test92865` kiểm tra hai filter với fixture; EXPLAIN của hai truy vấn lọc đạt trên DB cấu hình mà không đọc dữ liệu nghiệp vụ. Cụm thử đã dừng.
- **Giới hạn:** hai view trả `SELECT *` và không giới hạn số dòng khi không lọc; guard chưa phân quyền chức năng, chưa đo tải hay xác nhận độ chính xác numeric cho giá trị lớn. Không triển khai, thay schema hoặc ghi DB cấu hình.
- **Bước tiếp:** tiếp tục migration có kiểm soát theo phạm vi quyền, và thiết kế thu hồi phiên theo user/phân quyền.

## 2026-11-29 — Readiness và ba dropdown

- **Phạm vi:** thêm `GET /health/ready` kiểm tra `SELECT 1`; chuyển `GET /dropdown/dmnt`, `/dropdown/get-dmdvcs` và `/dropdown/units-dvt`, tất cả dropdown yêu cầu token user hoạt động. Danh sách đơn vị tiếp tục theo quyết định tạm cho user đăng nhập xem tất cả.
- **File:** health controller, dropdown controller/repository, module, test HTTP, script integration, OpenAPI/Postman và tài liệu. Các dropdown trả lỗi 503 khi DB lỗi; không trả danh sách rỗng giả thành công.
- **Kiểm thử:** `npm run api:generate`, typecheck, build và 12 test đạt; `npm audit --audit-level=low` báo 0 lỗ hổng. PostgreSQL 18 riêng `awa_auth_test92864` với fixture xác nhận readiness, ba dropdown, auth và rollback; `EXPLAIN` ba câu select đạt trên DB cấu hình mà không đọc dữ liệu nghiệp vụ. Không ghi vào DB cấu hình; đã dừng cụm thử.
- **Giới hạn:** readiness chỉ xác nhận truy vấn DB cơ bản, không kiểm tra schema, procedure hoặc secret; dropdown chưa phân quyền chức năng hoặc giới hạn số bản ghi, chưa kiểm thử tải. Không thay schema, triển khai hay khởi động lại API đang chạy.
- **Bước tiếp:** tiếp tục các lát cắt nghiệp vụ tiếp theo; thiết kế thu hồi phiên theo user, phân quyền chức năng và kiểm thử hiệu năng trên môi trường phù hợp.

## 2026-11-29 — Kiểm tra trạng thái user và quyền logout

- **Chỉ đạo:** người dùng không yêu cầu đối chiếu hành vi với client; tiếp tục triển khai các đầu việc tiếp theo.
- **Thay đổi:** guard và refresh token đã đăng nhập kiểm tra ID, tên và trạng thái user hiện tại; token khởi tạo vẫn refresh được khi phiên còn hạn. Tài khoản bị khóa, bị xóa hoặc đổi tên bị từ chối. Không thay schema hay quyền xem tất cả đơn vị đã được quyết định.
- **File:** auth service/repository, test HTTP, script integration và bảng tiến độ.
- **Kiểm thử:** typecheck, build và 10 test đạt; PostgreSQL 18 riêng với database `awa_auth_test92862` kiểm tra tài khoản bị khóa/đổi tên, refresh, logout và rollback đạt, sau đó dừng cụm. Truy vấn metadata chỉ đọc xác nhận tài khoản kết nối DB cấu hình có quyền DELETE trên bảng phiên; không ghi DB cấu hình.
- **Giới hạn:** token cũ có thể hoạt động lại nếu user được mở khóa hoặc đổi lại tên trước khi phiên hết hạn; chưa thu hồi theo user vì bảng phiên chưa lưu user. Chưa có phân quyền chức năng, xử lý đồng thời hoặc review bảo mật; mỗi request bảo vệ thêm một truy vấn user.
- **Bước tiếp:** thiết kế và kiểm thử thu hồi theo user và phân quyền theo chức năng; tiếp tục migrate các luồng tiếp theo.

## 2026-11-29 — Refresh và thu hồi phiên

- **Phạm vi / contract:** `PUT /auth/check-token` yêu cầu token và phiên DB còn hạn, token mới không vượt hạn phiên; thêm `PUT /auth/logout` xóa phiên tương ứng token, từ chối token không hợp lệ hoặc phiên không tồn tại. Đây là API mới và thay đổi hành vi refresh so với hệ cũ, cần đối chiếu client.
- **File:** auth controller/service/repository, test HTTP và OpenAPI, script integration, OpenAPI/Postman, `docs/api/README.md`, tiến độ và nhật ký. Không đổi schema.
- **Kiểm thử:** typecheck, build/sinh API và 10 test đạt; mock kiểm tra refresh, logout, phiên hết hạn/thiếu, token sai, lỗi DB, từ chối route được bảo vệ và login sau thu hồi. PostgreSQL 18 riêng tại localhost:55433 với database mới `awa_auth_test92861` chạy `scripts/auth-integration.cjs` đạt, gồm commit/rollback, phiên hết hạn, refresh/logout và từ chối token đã thu hồi; cụm đã dừng sau test. Fixture function tỷ giá là giả.
- **Giới hạn:** chưa xác nhận quyền DELETE trên DB cấu hình hoặc đối chiếu client, chưa chạy auth trên DB cấu hình. Không thu hồi mọi phiên theo user; chưa xử lý request đang chạy đồng thời với logout, phân quyền chức năng/đơn vị hay kiểm tra trạng thái user từng request. Database thử vẫn còn trong cụm riêng để phục vụ kiểm tra sau.
- **Bước tiếp:** đối chiếu contract và quyền DB trong môi trường được phép, thiết kế thu hồi theo user và phân quyền; tiếp tục đối chiếu dữ liệu danh mục thử.

## 2026-11-29 — Chặn login gia hạn phiên đã hết hạn

- **Phạm vi / quyết định:** `PUT /user/login` từ chối token có `expiredAt` sai hoặc đã hết hạn; câu cập nhật phiên chỉ nhận phiên DB còn hạn. Đây là thay đổi hành vi bảo mật so với nhánh lịch sử, cần đối chiếu client. Không thay schema hay locking.
- **File:** `src/auth/auth.service.ts`, `src/auth/auth.repository.ts`, `test/auth.test.ts`, `scripts/auth-integration.cjs` và bảng tiến độ.
- **Kiểm thử:** `npm.cmd run typecheck`, `npm.cmd run build`, `npm.cmd test` đạt (10 test; test HTTP dùng DB mock). Sandbox không khởi động được `tsx` do `uv_os_get_passwd`; test chạy ngoài sandbox đạt. `scripts/auth-integration.cjs` đã thêm tình huống phiên DB hết hạn nhưng chưa chạy: cụm thử cổng 55433 không lắng nghe.
- **Giới hạn / rủi ro:** chưa kiểm thử SQL mới trên PostgreSQL thật, chưa kiểm tra đồng thời hoặc đối chiếu client. `check-token` chưa kiểm tra phiên DB, logout/thu hồi và phân quyền chức năng/đơn vị chưa hoàn thiện; không xem là sẵn sàng production.
- **Bước tiếp:** chạy integration trên database thử riêng được xác nhận, chốt contract refresh/logout và quyền, sau đó triển khai và kiểm thử các luồng đó.

## 2026-11-29 — Kiểm tra tiến trình và tương thích cấu hình auth

- **Phạm vi:** kiểm tra ưu tiên khởi động lại API và so sánh secret cấu hình mà không in giá trị; không thay đổi cấu hình hay database.
- **Kết quả:** cổng 3000 đang có tiến trình nghe và `/health/live` trả HTTP 200; truy vấn thông tin tiến trình bằng CIM bị từ chối nên chưa xác định được chủ sở hữu hay code đang chạy. Không dừng hoặc khởi động lại tiến trình chưa xác định.
- **Cấu hình:** giá trị `LEGACY_AUTH_SECRET` trong `.env.local` khác secret khai báo tại `awa-be/config/local.js`. Đây là so sánh file cấu hình, không chứng minh cấu hình runtime backend cũ; không thực hiện login thật hoặc kiểm tra dữ liệu DB.
- **File:** `docs/PROGRESS.md` và nhật ký này. Không chạy test ứng dụng vì không đổi code.
- **Bước tiếp:** xác định tiến trình đang nghe và cấu hình backend cũ đang dùng; sau đó xử lý tương thích secret an toàn trước khi kiểm thử auth thật.

## 2026-11-29 — Sửa đường dẫn hướng dẫn và migration

- **Phạm vi:** đối chiếu skill `awa-next-progress` với repository; sửa tham chiếu cũ do `awa-next` và `awa-be` là hai repository cùng cấp. Chỉ dẫn `awa-be/AGENTS.md` áp dụng khi làm việc trong repository đó, không mặc định kế thừa sang AWA Next.
- **File:** `AGENTS.md`, `docs/CODING_RULES.md`, `docs/WORKFLOW.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS.md` và nhật ký này; không sửa skill vì quy trình của skill vẫn phù hợp.
- **Kiểm tra:** xác nhận các đường dẫn file đích tồn tại và rà soát các tham chiếu liên quan. Không chạy test ứng dụng hay database vì chỉ thay đổi tài liệu.
- **Giới hạn / quyết định chờ:** chưa xác minh lại trạng thái runtime hoặc nghiệp vụ; các quyết định mở trong bảng tiến độ giữ nguyên.
- **Bước tiếp:** tiếp tục các ưu tiên trong `PROGRESS.md` khi được yêu cầu.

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
- **Thay đổi:** thêm `docs/archive/ARCHITECTURE_MIGRATION.md` (hiện được lưu trữ sau khi gộp vào kế hoạch tổng thể) và `src/auth/auth.repository.ts`; chuyển SQL từ `auth.service.ts` sang repository, đăng ký provider trong `app.module.ts`. Giữ nguyên query, tham số, thứ tự thao tác và response.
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
- **Thay đổi:** thêm `docs/archive/INVENTORY_AUTH_DIVISION.md` (hiện được lưu trữ sau khi gộp vào `docs/ROUTES_AND_LOGIN.md`), cập nhật P02 trong `docs/PROGRESS.md`. Đối chiếu routes, policies, controllers, service, model, blueprint config và tìm test/caller theo route.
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
