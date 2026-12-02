# K020101: khảo sát nghiệp vụ ghi và hạch toán

Khảo sát ngày 2026-12-02 từ controller/service SQL Server trong `awa-be` và định nghĩa routine PostgreSQL trong catalog của DB cấu hình, chỉ đọc. Các routine có thể chứa phụ thuộc động chưa được thống kê hết; đây không phải xác nhận logic DB đã chạy đúng hay tương đương SQL Server. Không ghi dữ liệu DB cấu hình.

## Hợp đồng và trình tự cũ

- Thêm yêu cầu `so_ct`, `ma_nt`, `status`, `ma_qs`; kiểm tra kiểu `ty_gia`, `t_tien_nt`, `t_tien`, ngày `ngay_ct`, `ngay_lct`, parse chuỗi JSON `Detail` và `DetailTax`; kiểm tra trùng `PH11.so_ct`, kỳ khóa, lấy user từ auth và cố định `ma_ct = PK1`.
- Sửa và xóa yêu cầu `stt_rec`, kiểm tra kỳ khóa, `CheckEditVoucher`, `GetSysFlag`, đặt flag lần lượt `E`/`D`; sửa còn kiểm tra kiểu và parse hai mảng chi tiết. Trong lỗi được xử lý, cũ cố gắng xóa flag. Phải khảo sát các exception và đồng thời, không chỉ sao chép kiểm tra flag.
- `save` khi thêm đọc option `M_WS_ID`, gọi `GetSttRec`; routine này chèn một dòng master theo `dmct.m_phdbf` và cập nhật `stt_rec`, không phải hàm sinh mã thuần. Mỗi dòng thuế được kiểm tra `CheckExistsHDVao` với số/ký hiệu/ngày hóa đơn và mã số thuế, loại trừ `stt_rec` hiện tại.
- Ghi cập nhật `PH11`, xóa rồi thêm `CT11`/`CT11GT` chỉ khi mảng tương ứng không rỗng; chỉ câu lệnh chính cũ được bọc transaction. Sau đó gọi `SetSoct`, `GLCTPK1-Post`, `UpdateUserLog2` ngoài transaction đó. Xóa gọi `DeleteVoucher`, sau đó audit. Việc thiết kế lại transaction phải kiểm thử tương thích và đảm bảo lỗi hạch toán không để chứng từ ghi dở.
- Lưu ý controller cũ có thể trả lỗi sau khi dữ liệu chính đã commit; không nên xem hành vi đó là bảo đảm toàn vẹn tài chính. Chưa đối chiếu contract lỗi/rollback với người dùng và dữ liệu đại diện.

## Đồ thị hạch toán PK1 trong PostgreSQL

`GLCTPK1-Post` (~11 KB) lấy tên bảng từ `dmct`, đặt `sysflag`, xóa `posterrlog`, gọi `deletesdkh13`, tạo bảng tạm master/chi tiết/thuế, `posttable`, `adddmqssoct`, `setnulltodefaultvalueoftempdb` và nhánh PK1 `GLCTPK1-PostCTHHD`. Sau đó xóa các dòng liên quan trong `ct00`, `ctgt30`, `cttt20`, `cttt30`. Nếu trạng thái `0`, routine trở về tại đó; nếu `getpoststatus(..., 'CT00') = 1`, gọi bốn routine sau, rồi `updatesdkh13` (trừ nhánh trở về sớm):

| Routine | Vai trò quan sát từ định nghĩa |
|---|---|
| `GLCTPK1-Post;2` (~16,8 KB) | Tính các dòng đối ứng/hạch toán vào `ct00`; grouping, tính nợ/có, mã phân tích động, tùy chọn `M_POST_TD_TYPE`, `changefreecodeintable`, `getmergefields`. |
| `GLCTPK1-Post;4` (~4 KB) | Tạo dòng thuế `ctgt30`, xử lý tiền nội/ngoại tệ và trường cấu hình động. |
| `GLCTPK1-Post;20` (~5,4 KB) | Tạo `cttt20`, lọc danh sách tài khoản công nợ và nhóm tài khoản. |
| `GLCTPK1-Post;30` (~7,7 KB) | Tạo `cttt30`, tạo mã liên quan và lọc theo tài khoản công nợ. |

Routine chính bắt `WHEN OTHERS` và gọi `00_PostErrorLog`; cần kiểm chứng chính xác transaction và khả năng lỗi bị che khuất trước khi xem việc gọi routine thành công là hạch toán thành công. Nhiều nhánh sử dụng SQL động, `tsqlcompat`, metadata và `dbo.split`; danh sách trên không bao phủ mọi routine lồng.

`SetSoct` cập nhật quyển trong `dmqs` dựa vào `transform`, kiểm tra số và các bản ghi `cthhd`; `DeleteVoucher` dùng cấu hình bảng từ `dmct`, sao lưu vào các bảng `x_*`, xóa dữ liệu động và gọi nhiều routine, bao gồm `deletetablewithsttrec`, `deletesdkh13`, `deleteton13`. Nó còn xử lý các bảng liên quan như `ct70`, `ctclgiatk`, `cttt30`; phải xác định chính xác các nhánh áp dụng cho PK1 trước khi chuyển.

## Các bước để mở luồng ghi

Đã tách riêng kiểm tra trùng hóa đơn đầu vào vào `src/accounting/k020101/duplicate-input-invoice.ts`, chưa kết nối API ghi. Script `scripts/input-invoice-compare.cjs` đối chiếu bảy fixture với procedure và các hàm chuyển ngày sao chép từ catalog sang database thử riêng. Logic giữ phụ thuộc `tsqlcompat.str_to_datetime`; chưa kiểm tra dữ liệu đại diện hoặc đồng thời.

1. Lập đồ thị đầy đủ và hợp đồng kết quả cho các routine lồng, `dmct`, `posttable`, `getpoststatus`, chi tiết quyền/khóa và các cấu hình được phép; xác định nhánh thực tế của PK1 bằng dữ liệu fixture, không suy diễn từ tên.
2. Xây fixture DB riêng có schema, dữ liệu đại diện, số liệu nợ/có, thuế, công nợ, trạng thái 0 và đã post, trùng hóa đơn, quyển, nhiều dòng và trường động. So snapshot trước/sau với routine gốc khi môi trường cho phép, gồm cả audit và các bảng phụ.
3. Chuyển lần lượt kiểm tra và cấp mã, master/chi tiết, tính hạch toán từng bảng, ghi quyển, xóa và hoàn tác; test lỗi tại từng bước, commit/rollback toàn bộ và đảm bảo không ghi thiếu hạch toán. Thống nhất sự khác biệt có chủ đích với transaction cũ.
4. Chỉ mở API thêm/sửa/xóa khi cả đồ thị cần thiết được chuyển và đối chiếu. Chưa có đủ bằng chứng ước lượng thời gian hoặc chứng minh các nhánh và dữ liệu runtime; hạch toán là phạm vi lớn hơn CRUD đơn giản. Vấn đề đồng thời/locking đã được quyết định tạm hoãn, nhưng không được coi là đã sẵn sàng production.
