# Phạm vi truy cập dropdown

Ngày 2026-11-30, người dùng yêu cầu bỏ giới hạn dữ liệu theo đơn vị được gán cho các route dropdown còn lại và xác nhận giữ `ma_dvcs` làm bộ lọc do client chủ động truyền. Quyết định này thay thế chính sách giới hạn theo đơn vị/admin ghi trong các session trước.

- Các route dropdown vẫn yêu cầu JWT hợp lệ, phiên còn hạn và user hoạt động qua `UserTokenGuard`. Chưa có phân quyền theo chức năng hoặc đơn vị cho các dropdown.
- Khi route có hỗ trợ `ma_dvcs`, giá trị do client truyền vẫn được kiểm tra, bind và dùng làm bộ lọc; nếu client không truyền, ứng dụng không tự giới hạn kết quả theo đơn vị được gán. Với route biểu mẫu vốn yêu cầu `ma_dvcs`, tham số này vẫn bắt buộc.
- Với các bảng/view không có cột đơn vị, tham số không được dùng để tạo điều kiện SQL. Dropdown `get-dmnhomcc` tiếp tục bỏ qua `loai_nh` theo chỉ đạo trước vì cột không có trong database cấu hình.
- Hai dropdown procedure tiếp tục truyền `ma_dvcs` do client chọn vào procedure, không đối chiếu đơn vị được gán. Procedure và fetch cursor chạy trong cùng transaction rồi rollback; test hiện dùng procedure giả, chưa kiểm thử procedure thật.
- Các route có thể trả dữ liệu nhiều đơn vị và một số truy vấn dùng `SELECT *`, gồm dữ liệu nhân viên. Không xem chính sách này là phân quyền chức năng hay bằng chứng sẵn sàng production; cần rà phạm vi dữ liệu, trường nhạy cảm, hiệu năng và yêu cầu vận hành trước khi mở rộng sử dụng.
