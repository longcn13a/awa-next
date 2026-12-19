# Design

## Context

Xem `proposal.md` về mục tiêu và `specs/account-catalog/spec.md` về yêu cầu hành vi.

Bằng chứng từ backend cũ:

- `config/routes.js` đăng ký `PUT /k021901/replace`; `config/policies.js` áp dụng `token-auth` và `is-log-in`.
- `api/controllers/k02/k021901/replace.js` yêu cầu `old_tk0`, `new_tk0`, `tk_me`; giới hạn độ dài hai mã đầu tiên ở 16 ký tự và trả kết quả service qua `res.ok`.
- `api/services/k02/k021901Service.js` gọi `ChangeOrIncludeTK` với `new_value`, `tk_me`, `old_value`, `is_deleted = 0`, sau đó gọi `UpdateUserLog2`. Kết quả routine bị bỏ qua; actor audit lấy từ `option.user_name` rồi nội suy vào SQL; exception bị bắt và trả về `false`.
- Mã nguồn backend cũ không chứa thân các procedure được gọi. Định nghĩa PostgreSQL đang triển khai và dòng cấu hình `dmdm` được tra cứu qua kết nối chỉ đọc đã được cho phép, dùng cấu hình trong `.env.local`: PostgreSQL 18.7 trên loopback. Truy vấn chạy trong `BEGIN READ ONLY` và kết thúc bằng `ROLLBACK`; chỉ đọc định nghĩa routine/catalog cùng cấu hình `dmtk0`. Không gọi procedure và không đọc tài khoản hay các dòng dữ liệu nghiệp vụ khác.

AWA Next chưa có handler thay mã K021901. `src/catalog/shared/rename-list.ts` chỉ hỗ trợ `dmqs` và `dmdvcs`, đồng thời từ chối callback `store_gopsd` đã cấu hình; đây không phải implementation có thể dùng trực tiếp cho `dmtk0`.

## Verified Database Source and Effects

Các đối tượng đã kiểm tra: `dbo.ChangeOrIncludeTK`, `dbo."ChangeOrIncludeTK;2"`, `dbo.changelistid`, `dbo.CheckDeleteListIdDmtk;2`, `dbo.checkexistlistid`, `dbo.changelistid_updatesearch`, `dbo.smdm_update_search` và `dbo.updateuserlog2`. Đây là implementation PostgreSQL 18.7 hiện được triển khai trong môi trường non-production đã cấu hình, không phải mã nguồn SQL Server ban đầu. Chúng là bằng chứng về hành vi của routine PostgreSQL hiện tại, không phải bằng chứng độc lập xác nhận tương đương với SQL Server.

Dòng cấu hình `dbo.dmdm` của `dmtk0` có `id = 902`: bảng/view chính là `dmtk0`/`v_dmtk0`, khóa/giá trị là `tk0`, trường tìm kiếm là `tk0;ma_nt`, có 23 trường trong `doi_ma`, 239 bảng trong `doi_ma_table`, 42 bảng trong `xoa_table` và không cấu hình callback `store_gopsd`. Trong schema PostgreSQL 18.7 đã kiểm tra, 231/239 bảng có mặt và 460 cặp bảng/cột khớp catalog; 8 bảng cấu hình không có trong schema này. Metadata tìm kiếm có 10 cấu hình, thuộc 8 bảng phân biệt. Chỉ đọc cấu hình/catalog, không đọc dữ liệu nghiệp vụ.

Luồng gọi và tác động đã xác minh:

1. `ChangeOrIncludeTK` kiểm tra `new_tk0` đã tồn tại hay chưa. Nếu chưa tồn tại, routine cập nhật `tk_me` của tài khoản cũ; nếu đã tồn tại, bước cập nhật cấp tài khoản này không chạy.
2. Tùy tình trạng tài khoản đích, tài khoản con và tham chiếu, routine có thể trả về status hoặc tiếp tục xử lý. Routine có thể trả status `1` khi từ chối, status `2` khi cần xác nhận xóa tài khoản con của tài khoản đích, và status `3` sau nhánh thành công. Service backend cũ bỏ qua mọi kết quả routine và luôn trả `"successful"` trừ khi có exception. Service luôn truyền `is_deleted = 0`, nên API này không có cách xác nhận nhánh xóa ứng với status 2.
3. Routine lồng `ChangeOrIncludeTK;2` chuyển dữ liệu tài khoản tổng hợp qua 19 bảng chi tiết/tổng hợp (`cdhd`, `cdhd11`, `cdhdm`, `cdhdm11`, `cdkh`, `cdkh11`, `cdku`, `cdku11`, `cdtd`, `cdtd11`, `cdtd2`, `cdtd211`, `cdtd3`, `cdtd311`, `cdtk`, `cdtk11`, `cdtk13`, `cdvv`, `cdvv11`), gồm cập nhật nhóm, xóa và chèn dữ liệu.
4. `changelistid` dùng các trường `doi_ma` và bảng `doi_ma_table` trong metadata để cập nhật tham chiếu tài khoản trên tập bảng đã cấu hình. Routine kiểm tra khóa đích đã tồn tại hay chưa và có thể xóa dòng cũ khỏi bảng chính trước khi đổi các tham chiếu. `CheckDeleteListIdDmtk;2` kiểm tra các trường tham chiếu tài khoản được cấu hình trong danh sách bảng chi tiết truyền vào.
5. `changelistid_updatesearch` suy ra các tổ hợp bảng/view/khóa bị ảnh hưởng từ metadata và gọi `smdm_update_search` để tính lại giá trị tìm kiếm. Callback của dòng cấu hình `dmtk0` đang là null nên không có callback nào chạy trong cấu hình đã kiểm tra.
6. Sau routine, service backend cũ gọi `UpdateUserLog2`. Procedure đã kiểm tra chèn vào `dbo.userlogs` nếu `M_DETAIL_USERLOG = 1`, sau đó cập nhật hoặc chèn `dbo.userlog2`. `src/system/audit-log.ts` của AWA Next thực hiện mẫu audit này bên trong transaction của caller và có thể dùng actor đã xác thực.

Một số procedure dựng SQL động bằng cách nối giá trị mã tài khoản (`checkexistlistid`, `changelistid`, `smdm_update_search`). Implementation mới không được tái sử dụng các đường SQL động này với giá trị từ request; phải bind giá trị và kiểm tra identifier lấy từ metadata. Service cũ gọi routine và audit thành các lệnh riêng, nên chưa có bằng chứng hai thao tác này nguyên tử. AWA Next phải thực hiện các cập nhật tham chiếu, số dư, tìm kiếm và audit bắt buộc trong cùng transaction.

## Business Decisions Confirmed

- Routine không có nhánh no-op rõ ràng khi `old_tk0` trùng `new_tk0`. Theo luồng điều khiển đã đọc, mã đích được xem là đã tồn tại và đi vào nhánh xử lý mã đích hiện hữu. Nếu không có tài khoản con, nhánh này xóa các dòng khớp mã cũ trong `dmtk0`, `dmtk` và `dmnx`, rồi chạy routine số dư và đổi tham chiếu; không thấy bước tạo lại dòng tài khoản chính `dmtk0`. Vì vậy trường hợp này có nguy cơ xóa tài khoản thay vì không làm gì. Nếu có tài khoản con, luồng có thể trả status `1` hoặc `2`. Đây là phân tích tĩnh định nghĩa, chưa thực thi để xác nhận runtime.
- Quy tắc mã trùng đã được người dùng chọn: từ chối trước mọi thao tác ghi.
- Routine không kiểm tra `old_tk0` có tồn tại trước khi chạy các bước còn lại; người dùng chọn API mới trả not found và không ghi dữ liệu/audit nếu không có tài khoản nguồn.
- Khi mã đích đã tồn tại, `tk_me` request không được routine cũ áp dụng cho tài khoản đích. Người dùng chọn giữ nguyên cấp cha hiện có của mã đích khi hợp nhất; khi mã đích chưa tồn tại, `tk_me` request vẫn được dùng để cập nhật cấp cha của tài khoản cũ.
- Status `1` được ánh xạ thành lỗi xung đột; status `2` thành lỗi cần xác nhận. Vì API hiện tại không có bước xác nhận và luôn truyền `is_deleted = 0`, status `2` không được phép xóa tài khoản con. Không tìm thấy contract frontend trong workspace đã kiểm tra.
- Contract đã đối chiếu: backend cũ yêu cầu `old_tk0`, `new_tk0`, `tk_me` và trả `data: "successful"` khi service báo thành công. Không có mã nguồn frontend/caller phía client trong workspace. Quyền `edit` menu `02.19.01` là khác biệt so với policy login-only và đã được người dùng chọn từ giai đoạn lập plan. Không còn chờ quyết định chủ nghiệp vụ cho các mục trên.
- Người dùng xác nhận các giá trị `NULL` của khóa nhóm số dư được xem là cùng một nhóm khi các khóa còn lại trùng nhau. Catalog PostgreSQL non-production xác nhận các cột khóa được dùng trong 19 bảng số dư đều cho phép `NULL`; vì vậy các phép nối giữa tổng hợp, dòng nguồn và dòng đích phải dùng so sánh null-safe để không bỏ sót hoặc nhân đôi số dư. Đây là quy tắc đã chọn cho AWA Next, không phải bằng chứng parity với routine legacy.

## Goals / Non-Goals

**Goals:**

- Triển khai hành vi thay mã `dmtk0` đã xác minh sau khi rà soát định nghĩa nguồn và metadata.
- Yêu cầu quyền `edit` trên menu `02.19.01` theo lựa chọn của người dùng.
- Giữ mọi thay đổi dữ liệu bắt buộc và audit trong một transaction; lấy actor từ identity phía máy chủ đã xác thực; chỉ báo thành công sau khi thao tác được chấp nhận và commit.

**Non-Goals:**

- Triển khai hoặc sửa các route K02 khác, routine cơ sở dữ liệu, schema hoặc dữ liệu production.
- Đoán bảng tham chiếu còn thiếu, hành vi callback, thứ tự tìm kiếm, quy tắc xung đột hoặc ngữ nghĩa status/lỗi.
- Dùng lại `renameList` cho `dmtk0` khi chưa chứng minh cấu hình và hành vi tương thích.

## Decisions

1. **Dùng định nghĩa đã triển khai làm bằng chứng, không dùng routine để gọi thay implementation.** Đồ thị routine PostgreSQL và cấu hình hiện tại được ghi ở trên. Phải giải quyết các quyết định nghiệp vụ/API chưa rõ trước khi triển khai; không chạy routine để khám phá hành vi hoặc khẳng định tương đương SQL Server chỉ từ catalog PostgreSQL.
2. **Chuyển logic routine đã xác minh vào ứng dụng.** Dùng pattern transaction/executor hiện có và bind giá trị. Identifier từ metadata phải được đối chiếu catalog và allowlist tường minh; tuyệt đối không nối input request vào SQL. Gộp số dư theo đúng khóa/cột cộng của 19 bảng và so sánh khóa nhóm bằng `IS NOT DISTINCT FROM` để xử lý `NULL` theo quyết định đã xác nhận; `cdkh` và `cdku` dùng danh sách cột chèn đã xác minh, bỏ cột identity `stt_rec`.
3. **Áp dụng mô hình quyền người dùng đã chọn.** Yêu cầu quyền `edit` trên menu `02.19.01`. Đây là khác biệt có chủ đích so với policy chỉ yêu cầu đăng nhập ở backend cũ; phải ghi nhận tác động phía client và có test cho phép/từ chối.
4. **Đảm bảo thao tác ghi và audit nguyên tử.** Thực hiện các tác động thay mã đã xác minh và audit bắt buộc trong cùng transaction. Dùng actor xác thực, không dùng `user_name` từ request. Từ chối mã nguồn không tồn tại và ánh xạ status từ chối đã xác minh; không lặp lại response có vẻ thành công khi routine từ chối.
5. **Kiểm chứng theo từng giai đoạn.** Unit/HTTP test bao phủ validation, quyền và ánh xạ response. Integration PostgreSQL trên fixture dùng một lần bao phủ tác động đã xác nhận, commit, rollback và audit. Đối chiếu parity nghiệp vụ cần một bộ dữ liệu đại diện được duyệt riêng; dữ liệu synthetic không phải nghiệm thu.

## Risks / Trade-offs

- [Phạm vi ghi phụ thuộc metadata lớn] → Cấu hình hiện tại bao gồm 239 bảng tham chiếu và 19 bảng chi tiết/số dư; phải kiểm tra identifier và độ bao phủ test, không giả định chỉ đổi một bảng.
- [Quyền chặt hơn legacy] → Người dùng không có quyền sửa menu có thể mất quyền gọi API; cần kiểm tra role và kỳ vọng client trước khi bật route.
- [Service cũ bỏ qua status routine và tin actor từ request] → Phải phân biệt status từ chối đã xác minh và lấy actor từ token/identity đã xác thực.
- [Metadata động hoặc callback] → Từ chối identifier không hỗ trợ/mơ hồ và callback ngoài hợp đồng an toàn đã rà soát; không thực thi callback động từ cấu hình.
- [Routine cũ không kiểm tra mã nguồn tồn tại] → Theo quyết định của người dùng, API mới trả not found trước khi ghi; đây là khác biệt có chủ đích để không báo thành công cho thao tác không đổi dữ liệu.
- [PostgreSQL synthetic không chứng minh parity nghiệp vụ] → Chưa đánh dấu nghiệm thu nghiệp vụ cho đến khi đối chiếu trên dữ liệu đại diện được duyệt.

## Migration Plan

1. Ghi nhận nguồn routine/cấu hình đã triển khai và đồ thị gọi/tác động; xin owner quyết định các trường hợp nghiệp vụ và contract response còn chưa rõ.
2. Cập nhật plan/spec theo quyết định đã duyệt trước khi triển khai.
3. Triển khai route, quyền, validation, thao tác repository dùng SQL tham số, transaction, audit và coverage OpenAPI/Postman.
4. Chạy unit/HTTP test và integration PostgreSQL trên fixture dùng một lần, gồm thiếu quyền, input không hợp lệ, commit thành công, routine từ chối, lỗi audit và rollback.
5. Đối chiếu kết quả bằng dữ liệu đại diện do owner duyệt trước khi ghi nhận nghiệm thu nghiệp vụ. Không chạy change này trên production trong quá trình implementation hoặc test.

Mỗi request phải nguyên tử; lỗi ở bất kỳ cập nhật hay audit bắt buộc nào phải rollback toàn bộ thao tác. Hiện không dự kiến migration schema. Nếu API được triển khai sau này, rollback code không tự hoàn tác các thay đổi mã tài khoản đã commit; phải thống nhất phương án khôi phục vận hành trước khi dùng production.
