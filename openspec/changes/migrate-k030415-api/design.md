# Design

## Context

Xem `proposal.md` về lý do và phạm vi; các hành vi công khai được định nghĩa trong `specs/accounting/k030415-catalog/spec.md`.

Legacy khai báo năm route K030415 trong `awa-be/config/routes.js`; `awa-be/config/policies.js` yêu cầu `token-auth` và `is-log-in`. Controller gọi `k030415Service` cho `dmtknh` và `v_dmtknh`. Add/update ở nhánh SQL Server ghi audit sau khi ghi dữ liệu, không cùng transaction; nhánh PostgreSQL của delete gọi kiểm tra tham chiếu, DELETE và `UpdateUserLog2` trong một transaction. `UpdateUserLog2` ghi `userlogs` khi `dbo.sysvar.M_DETAIL_USERLOG = '1'`, sau đó tăng hoặc tạo `dbo.userlog2` cho action không rỗng.

Nguồn legacy đã đọc: `awa-be/config/routes.js`, `awa-be/config/policies.js`, các controller `awa-be/api/controllers/k03/k030415/{add,get,search,update,delete}.js`, `awa-be/api/services/k03/k030415Service.js`, `awa-be/api/services/checkStoreService.js` và `awa-be/STORED_PROCEDURE_INVENTORY.md`. Inventory xác nhận đây là routine được gọi nhưng không chứa thân routine.

Sau khi người dùng xác nhận target `.env.local`, chỉ đọc catalog và một dòng cấu hình metadata trong PostgreSQL `csfa` tại loopback, cổng 5432, phiên bản 18.7; mọi truy vấn nằm trong `BEGIN READ ONLY` và kết thúc `ROLLBACK`. Không gọi procedure, không đọc hàng nghiệp vụ và không ghi DB.

- `dbo.dmtknh.tk` là `dbo.udt_tk` trên `citext`, giới hạn 16 ký tự, `NOT NULL` và `PRIMARY KEY`; đây là uniqueness guarantee khi ghi đồng thời. `tk_nh` giới hạn 24; `ten_nh`/`ten_nh2` giới hạn 254. Các trường ghi khác có giới hạn domain: `tinh_thanh` 24, `dien_thoai` 50, `fax` 40, `e_mail` 256, `home_page`/`doi_tac` 32, `ma_so_thue` 18, `ghi_chu` 4000; `date`/`date0` là `timestamp(0) without time zone`, `user_id`/`user_id0` là integer. Ngoài khóa chính và NOT NULL trên `tk`, không thấy constraint khác.
- `dbo.dmtknh` có trigger `tsql_smalldatetime` làm tròn `date`, `date0` và các trường ngày mở rộng đến phút gần nhất; không thấy trigger cập nhật `search`. Add legacy khai báo `status='1'` nhưng không đưa vào INSERT; PostgreSQL không có default. Theo quyết định người dùng, API mới sẽ ghi rõ `status='1'`.
- `dbo.v_dmtknh` là view trên `dbo.dmtknh`, nối `dbo.dmtk` bằng `tk` và nối ba alias `dbo.dmbc` bằng `id_unc`, `id_unc_e`, `id_unc_b`; view trả các cột danh mục, tên tài khoản/tên ngân hàng, thông tin audit và nhãn tiền tệ. Search cố định trên `tk`/`ten_nh`; identifier `select`/`sort` chỉ được lấy từ cột view đã xác minh.
- Dòng `dbo.dmdm` có `ma_dm='dmtknh'`, `table_name='dmtknh'`, `doi_ma='tk'`, `xoa_table='cdhd;cdhdm;cdkh;cdku;cdtd;cdtd2;cdtd3;cdtk;cdvv;ct00;cttt20;cttt30;ph26;ph36;ph41;ph46;ph51;ph56;phcmo;phdmo'`. Cả 20 bảng đều tồn tại trong `dbo` và có cột `tk` cùng domain `dbo.udt_tk`.
- Định nghĩa `dbo.checkdeletelistid` đã tìm thấy trong PostgreSQL. Thân routine tách `doi_ma`, tìm các bảng/cột trong metadata hệ thống, lọc theo `xoa_table`, loại bảng chính và danh sách loại trừ, rồi kiểm tra giá trị; status `0` nghĩa là không thấy tham chiếu, `1` nghĩa là có. Tuy nhiên routine gọi `tsqlcompat.exec_tsql_out`, wrapper này gọi `tsqlcompat.exec_tsql` không có trong catalog hiện tại (catalog chỉ có các routine `exec_tsql_*`); do đó không thể xác nhận runtime và không được gọi routine này.
- Routine loại `cdtk` khỏi danh sách toàn cục dù `dmdm.xoa_table` của `dmtknh` liệt kê `cdtk`. Người dùng chọn kiểm tra `cdtk` cho riêng K030415; AWA Next sẽ ghi nhận đây là sửa khác biệt có chủ đích, dùng helper tham chiếu hiện có với ngoại lệ cục bộ, không đổi loại trừ của catalog khác.

Đã xác minh hai sai lệch/rủi ro ở legacy:

- Controller search truyền `search.value`, nhưng service lấy `where.params`; request có search text không bind giá trị `@search`.
- `select` và `sort` do caller truyền được ghép trực tiếp vào SQL. `where.query` hiện được tạo từ các field cố định trong controller nhưng cũng được ghép chuỗi; repository mới phải tự tạo predicate cố định và bind search value.

AWA Next đã có `DatabaseService.transaction`, `catalogSearchOptions`, `checkDeleteListId`, `updateUserLog` và mẫu controller/repository K021901. Helper xóa hiện chỉ khai báo một số catalog cụ thể; chưa xác minh có thể áp dụng nguyên trạng cho `dmtknh`.

## Goals / Non-Goals

**Goals:**

- Chuyển trọn năm route K030415 sang controller/repository AWA Next, giữ envelope và hành vi legacy đã xác minh.
- Dùng truy vấn PostgreSQL có tham số; chỉ cho phép cột search/select/sort đã xác minh từ view.
- Đảm bảo ghi dữ liệu và audit cùng transaction; actor lấy từ token.
- Kiểm tra schema, routine xóa và tương thích API bằng bằng chứng phi production trước khi kết luận.

**Non-Goals:**

- Migrate mã K03 khác, K022105 hoặc các API khác của repository.
- Thay schema, thêm constraint/locking hoặc sửa routine database.
- Thay đổi chính sách được người dùng chọn: token và đăng nhập là đủ; không thêm quyền menu theo hành động trong change này.
- Nghiệm thu production hoặc parity nghiệp vụ khi chưa có đối soát được duyệt.

## Decisions

1. **Giữ xác thực legacy theo quyết định người dùng.** Dùng `UserTokenGuard`; không thêm `MenuPermissionService`. Đây là khác biệt so với `K021901 replace`, không phải mặc định cho các API sau. Việc này đồng nghĩa mọi tài khoản đăng nhập có thể thêm/sửa/xóa K030415.

2. **Đưa toàn bộ giá trị SQL qua bind và kiểm soát identifier.** Dùng `catalogSearchOptions` cùng allowlist lấy từ metadata `v_dmtknh`; không nhận biểu thức SQL từ `select`/`sort`. Giữ giới hạn helper hiện có: search text 256 ký tự, `limit` tối đa 1000, `skip` tối đa 1.000.000. Dùng mặc định service đang chạy `tk, ten_nh ASC`, `limit=10`, `skip=0`; tài liệu API legacy ghi default sort khác (`ten_nh ASC`), nên OpenAPI mới phải phản ánh hành vi được chọn. Sửa việc không bind search text và giữ xử lý `%` literal theo ý đồ controller legacy. So sánh semantics case/collation với PostgreSQL trước nghiệm thu.

3. **Dùng controller/repository và transaction hiện hữu.** Controller kiểm tra input, lấy actor đã xác thực và trả envelope; repository sở hữu SQL. Add/update/delete chạy trong `DatabaseService.transaction`; gọi `updateUserLog` trong cùng transaction để audit lỗi làm rollback. Không dùng credential hay `user_name` gửi từ client làm actor.

4. **Kiểm tra tham chiếu theo metadata đã xác minh.** `dbo.dmdm` cấu hình `doi_ma=tk` và 20 bảng; dùng helper `checkDeleteListId` hiện có, truyền ngoại lệ chỉ cho `cdtk` theo quyết định người dùng. Không gọi routine PostgreSQL hiện tại vì wrapper phụ thuộc `tsqlcompat.exec_tsql` không có trong catalog. Test synthetic phải chứng minh `cdtk` đang tham chiếu sẽ chặn xóa; các catalog khác giữ nguyên danh sách loại trừ hiện tại.

5. **Dựa vào khóa chính hiện có.** `dbo.dmtknh` có `PRIMARY KEY (tk)`; add/update vẫn kiểm tra trùng để trả lỗi nghiệp vụ rõ ràng, còn constraint là bảo vệ cuối cùng khi ghi đồng thời. Change không thêm constraint hoặc locking.

6. **Kiểm thử theo lớp và không nâng mức bằng chứng.** Unit/HTTP test kiểm tra route, auth, validation, lỗi, search allowlist và actor. PostgreSQL integration trên DB synthetic riêng kiểm tra thao tác ghi, tham chiếu, audit, commit/rollback. Không dùng test synthetic để tuyên bố đối soát nghiệp vụ hay production acceptance.

7. **Khởi tạo trạng thái rõ ràng.** Do PostgreSQL không có default cho `status` và người dùng yêu cầu cụ thể, add mới sẽ ghi `status='1'`, khác với câu INSERT legacy đã đọc nhưng phù hợp biến `status` được khai báo trong service. Trigger DB tiếp tục làm tròn các timestamp như hiện tại.

## Risks / Trade-offs

- **Mọi người dùng đăng nhập có thể sửa danh mục** → Đã ghi là quyết định có chủ đích của người dùng; test chỉ xác nhận yêu cầu token. Không suy rộng chính sách này sang module khác.
- **Thiếu schema và định nghĩa `CheckDeleteListId`** → Đây là cổng trước implementation; chỉ tiếp tục sau khi có nguồn phi production có thể đọc. Không xóa nếu không xác minh được semantics.
- **Search legacy không hoạt động đúng khi có từ khóa và cho phép identifier động** → Sửa bằng bind và allowlist. Caller phụ thuộc cột/sort ngoài metadata view có thể bị từ chối; cần kiểm tra client khi có thể.
- **Default sort trong comment API khác default thực thi** → Chọn hành vi service (`tk, ten_nh ASC`) làm mặc định và kiểm tra lại với caller trước rollout.
- **Ghi đồng thời có thể tạo khóa trùng nếu không có constraint phù hợp** → Chỉ đọc catalog để xác minh; không tự sửa schema/locking trong change này.
- **Audit lỗi sẽ rollback dữ liệu thay vì để lại thay đổi như đường legacy có thể làm** → Đây là hành vi nguyên tử cần thiết; test integration phải xác nhận rollback cho cả add/update/delete.

## Migration Plan

1. Đọc catalog PostgreSQL phi production trong transaction chỉ đọc để xác nhận cột, domain, khóa của `dmtknh`/`v_dmtknh`, cấu hình `dmdm` và thân routine; ghi rõ routine chưa xác minh runtime do thiếu helper. Đối chiếu route/policy/service và quyết định riêng về `cdtk` đã được người dùng xác nhận.
2. Chốt allowlist search/select/sort từ view, giới hạn `tk` 16 ký tự (khác kiểm tra 50 ký tự của controller nhưng khớp domain DB), lỗi legacy, semantics tìm kiếm và khóa chính hiện có. Cập nhật spec trước implementation; sinh OpenAPI/Postman từ controller sau khi route được đăng ký.
3. Thêm controller/repository, đăng ký module, cập nhật OpenAPI/Postman và test HTTP/unit.
4. Chạy integration trên DB synthetic tách biệt cho đọc/tìm kiếm, ghi, kiểm tra tham chiếu, audit, commit/rollback; chạy typecheck/build và OpenSpec validation.
5. Rollback triển khai bằng cách không đăng ký route hoặc revert phần code của batch. Không có thay đổi schema cần rollback.

Không có câu hỏi thiết kế nào được trì hoãn mà làm thay đổi spec hoặc cách triển khai. Thiếu source/schema ở bước 1 là blocker dừng, không phải giả định để tiếp tục.
