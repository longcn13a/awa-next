# Danh mục khảo sát nghiệp vụ

Đây là bản đồ khởi đầu, **chưa phải đặc tả nghiệp vụ**. Tên và liên hệ bên dưới chỉ dựa trên cấu trúc/nhãn tìm thấy; chủ nghiệp vụ cần xác nhận. Trạng thái tất cả: chưa hoàn tất kiểm kê, chưa chuyển sang AWA Next, chưa nghiệm thu.

| Nhóm nguồn | Dấu hiệu trong code cũ | Các luồng cần xác minh | Phụ thuộc / rủi ro |
|---|---|---|---|
| `auth`, `user`, `permission` | Token, login, người dùng, quyền | Cấp/thu hồi phiên; thêm/sửa/xóa; quyền theo hành động/đơn vị | Mật khẩu giải mã được ở hệ cũ; xác định IdP, tài khoản khóa, token cũ, kiểm soát quản trị |
| `system`, `dropdown`, `k01` | Tham số, tỷ giá, danh mục, mã giao dịch | Đọc/sửa, tìm kiếm, phân trang, import danh mục | Filter đơn vị, giá trị số, `LIKE`, mapping routine |
| `k02`, `k03` | Mã phân hệ, nhiều chứng từ/phân bổ | Phân loại chính xác với chủ nghiệp vụ; CRUD, kiểm tra, tính toán, báo cáo | Procedure, thứ tự ghi, ngày khóa sổ, đối soát số tiền |
| `k04`, `k05` | Dấu hiệu thuế, khách hàng, chứng từ mua/bán và công nợ | Xác minh tên từng luồng, hạch toán, hóa đơn, chi phí, thuế | Mối liên hệ chứng từ, quyền, số liệu và hủy/điều chỉnh |
| `k08` | Danh mục vật tư, nhập/xuất/chuyển kho, tồn, tính giá | Xác nhận workflow, kho/lô/dự án, giá bình quân/FIFO, chênh lệch | Đồng thời, tồn âm, giá vốn, khóa kỳ, chính xác tài chính |
| `k09` | Các action và service theo mã chức năng | Kiểm kê và xác nhận phân hệ thực tế | Không suy đoán nghiệp vụ từ mã |
| `k20`, `k25` | Tài sản và công cụ dụng cụ theo tên service | Danh mục, điều chuyển, tính/phân bổ, báo cáo | Khấu hao/phân bổ, kỳ kế toán, dữ liệu đối soát |
| `k35` | Mã chức năng và báo cáo | Kiểm kê action, xác nhận tên và quyền | Không suy đoán nội dung từ mã |
| `report`, `handle` | Báo cáo, xuất file, xử lý dữ liệu | Hợp đồng biểu mẫu, bộ lọc, xuất file, tác vụ xử lý | Quyền báo cáo, dữ liệu lớn, tính nhất quán và audit |
| `connection` | Kiểm tra kết nối DB | Xác minh route có công bố thực tế và có cần giữ | Rủi ro kết nối do người dùng chỉ định; không tự mở endpoint |

## Mẫu hồ sơ mỗi luồng

Mỗi luồng được tạo file/hàng riêng khi khảo sát, không điền giả định như dữ kiện:

- ID nghiệp vụ và tên đã xác nhận; owner; mức ưu tiên; client; môi trường; nguồn code và phiên bản.
- Route/method/action; quyền và phạm vi dữ liệu; input/validation; output/status/error; thay đổi hợp đồng đã duyệt.
- Điều kiện trước, các bước chính/phụ, kết quả, thao tác hủy/đảo, kiểm soát kỳ, quy tắc tiền/ngày/đơn vị.
- Caller/service/query/routine/table; nguồn DB; giao dịch; audit; tác động phụ; thời gian chờ; các phụ thuộc và ngoại lệ.
- Fixture phi nhạy cảm và kết quả dự kiến được duyệt; test success/fail/quyền/transaction/boundary; đối chiếu với nguồn; kết quả và người nghiệm thu.
- Trạng thái: chưa khảo sát / đang khảo sát / đã xác nhận / đang xây / đang kiểm / chờ nghiệp vụ / hoàn tất; liên kết bằng chứng và rủi ro còn mở.

## Điểm cần xác minh sớm

1. Số và danh sách API thực sự được client gọi; route không có policy và các API quản trị/quyền.
2. `v_dmtd`, `v_dmtd2`, `v_dmtd3` không có `ma_dvcs` theo ghi chú cũ: xác minh ai được xem dữ liệu trước khi áp dụng vào hệ mới.
3. Chi tiết audit phụ thuộc cấu hình `M_DETAIL_USERLOG`; không đồng nhất log tổng hợp với audit từng thao tác.
4. PostgreSQL migration chưa hoàn chỉnh; `refcursor`, overload và trạng thái session có thể ảnh hưởng pool. Xác minh từng routine.
5. Numeric tài chính từng được chuyển sang JS number để giữ contract cũ; phải đánh giá sai số và thống nhất contract mới trước khi đổi.
