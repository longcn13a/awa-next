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

## K03 — Kiểm kê route API đã xác minh

Đối chiếu chỉ-đọc `D:\Project\AWA\awa-be\config\routes.js` và `config/policies.js` ngày 2026-12-19: có **68 method/path thuộc 20 module**; cả 20 policy module đều yêu cầu `token-auth` và `is-log-in`. Bảng route đầy đủ cũng được theo dõi trong change `openspec/changes/migrate-k03-api/specs/accounting/k03-api/spec.md`.

| Module | Method/path |
|---|---|
| K030101 | `POST /k030101/add`; `GET /k030101/get`; `PUT /k030101/update`; `DELETE /k030101/delete`; `PUT /k030101/master`; `PUT /k030101/detail` |
| K030102 | `POST /k030102/add`; `GET /k030102/get`; `PUT /k030102/update`; `DELETE /k030102/delete`; `PUT /k030102/master`; `PUT /k030102/detail`; `PUT /k030102/get-hd` |
| K030103 | `POST /k030103/add`; `GET /k030103/get`; `PUT /k030103/update`; `DELETE /k030103/delete`; `PUT /k030103/master`; `PUT /k030103/detail` |
| K030104 | `POST /k030104/add`; `GET /k030104/get`; `PUT /k030104/update`; `DELETE /k030104/delete`; `PUT /k030104/master`; `PUT /k030104/detail`; `PUT /k030104/get-hd` |
| K030120 | `POST /k030120/add`; `GET /k030120/get`; `PUT /k030120/search`; `PUT /k030120/update`; `DELETE /k030120/delete` |
| K030122 | `POST /k030122/add`; `GET /k030122/get`; `PUT /k030122/update`; `DELETE /k030122/delete`; `PUT /k030122/master`; `PUT /k030122/detail` |
| K030124 | `PUT /k030124/update` |
| K030201 | `PUT /k030201/grid` |
| K030202 | `PUT /k030202/grid` |
| K030229 | `PUT /k030229/grid` |
| K030343 | `PUT /k030343/grid` |
| K030345 | `PUT /k030345/grid` |
| K030348 | `PUT /k030348/grid` |
| K030415 | `POST /k030415/add`; `GET /k030415/get`; `PUT /k030415/search`; `PUT /k030415/update`; `DELETE /k030415/delete` |
| K030416 | `POST /k030416/add`; `GET /k030416/get`; `PUT /k030416/search`; `PUT /k030416/update`; `DELETE /k030416/delete`; `PUT /k030416/replace` |
| K030419 | `POST /k030419/add`; `GET /k030419/get`; `PUT /k030419/search`; `PUT /k030419/update`; `DELETE /k030419/delete` |
| K030605 | `PUT /k030605/calculate` |
| K030610 | `PUT /k030610/calculate` |
| K030615 | `PUT /k030615/calculate` |
| K030625 | `POST /k030625/add`; `GET /k030625/get`; `PUT /k030625/search`; `PUT /k030625/update`; `DELETE /k030625/delete` |

Inventory route không đồng nghĩa đã xác minh contract nghiệp vụ. K030415 đã có implementation và HTTP/unit tests nhưng còn chờ PostgreSQL integration; contract và nguồn từng module còn lại phải được kiểm tra riêng trước khi triển khai.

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
