# Rà soát routine của nghiệp vụ đã chuyển

Kiểm kê lời gọi trực tiếp trong `src` ngày 2026-12-01; định nghĩa routine trong PostgreSQL cấu hình được đọc từ catalog. Đây là danh sách đầu vào, chưa chứng minh đã bao quát function gọi gián tiếp trong view, trigger hay routine lồng.

| Routine | Caller / phạm vi | Nhận xét và trạng thái |
|---|---|---|
| `smusernk` | K010430 lịch sử, chỉ loại `3` | Đã chuyển nhánh này thành SQL trong repository; lọc theo user, join `userinfo`, trả các cột log tổng hợp và sắp xếp như routine. Đối chiếu thực tế mới chỉ với user thử không tồn tại; cần đối chiếu dữ liệu đại diện. Các loại khác không được caller này sử dụng. |
| `getrates` | `/system/get-rates` | Đã chuyển truy vấn tỷ giá mới nhất, mặc định 1, numeric(19,12), format thời gian đến phút vào code. Integration fixture kiểm tra tỷ giá quá khứ/tương lai, không có dòng và NULL. Chưa đối chiếu routine với dữ liệu đại diện, ranh giới phút và locale trên môi trường đích. |
| `getoptions` | K010149 danh sách | Đã chuyển luồng flag mặc định sang truy vấn trong repository; giá trị người dùng ưu tiên đơn vị rồi mặc định. So sánh khớp 200 dòng với user/đơn vị thử không có override; integration kiểm tra các mức override và giới hạn domain. Chưa đối chiếu trường hợp nhiều dòng userpro cùng khóa: routine UPDATE FROM không quy định dòng thắng. |
| `updateoption` | K010149 cập nhật | Ngoài lưu options/userpro/dmdvcspro còn sửa menu, sysvar, cấu hình và có gọi động `UpdateOptions`; cần rà toàn bộ nhánh và routine lồng. |
| `updateuserlog2` | Audit của K01, tiền tệ và đơn vị | Ghi log tổng hợp và log chi tiết tùy cấu hình; cần giữ transaction, thời gian, host, điều kiện và hành vi lỗi. |
| `checkdeletelistid` | Xóa tiền tệ, đơn vị, quyển chứng từ | Dựa vào cấu hình `dmdm`, metadata bảng/cột và danh sách loại trừ; SQL động và helper cần khảo sát đầy đủ. |
| `changelistid` | Đổi mã quyển chứng từ | Sửa nhiều bảng theo metadata/cấu hình, xử lý trùng và gọi routine khác; cần xác định ảnh hưởng trước khi thay. |
| `change_ma_dvcs` | Đổi mã đơn vị | Sửa nhiều bảng theo metadata, có kiểm tra mã, cập nhật search và routine động; chưa đối chiếu tác động thực tế. |
| `getdmct` | Danh sách chứng từ trong quyển | Cần đọc đầy đủ logic, mapping kết quả và phụ thuộc. |
| `dmdtpbck` | Dropdown phân bổ | Đã chuyển sáu nhánh và logic `inlist2` vào truy vấn trong repository; giữ chọn loại theo số, lọc prefix/wildcard và xử lý rỗng/NULL. So sánh 80 trường hợp filter và 11 trường hợp loại với PostgreSQL thật; integration fixture kiểm tra đủ sáu nhánh. Chưa đối chiếu toàn bộ dữ liệu và collation đại diện. |
| `CACTPT1-InitTt` | Dropdown thanh toán | Đã đọc định nghĩa: tính số đã thanh toán từ `cttt20`, lọc hóa đơn còn tiền và áp dụng tùy chọn `M_PB_DVCS_CK`; kết quả gồm toàn bộ cột cùng `ngay_dh`, `tien_cl`. Cần đối chiếu kiểu, NULL, wildcard và cột trước khi chuyển; caller hiện rollback sau khi đọc. |

Với mỗi routine: đối chiếu signature và các nhánh đang sử dụng; phân tích procedure/function lồng, trigger và side effect; bảo toàn transaction, kiểu dữ liệu, thứ tự, lỗi và contract; dùng bind/allowlist; kiểm thử kết quả và commit/rollback trên DB thử tách biệt, rồi đối chiếu hệ nguồn. Không xem fixture procedure giả hoặc kết quả rỗng là đối soát nghiệp vụ.
