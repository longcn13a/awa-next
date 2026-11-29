# Phạm vi đơn vị cho 32 dropdown chuyển sau

Quyết định 2026-11-29: theo lựa chọn của người dùng, user thường chỉ xem dữ liệu thuộc đơn vị được gán; admin xem tất cả. Quyết định này áp dụng cho 32 dropdown được bổ sung trong session này. Quyền xem toàn bộ danh mục đơn vị đã được quyết định trước đó vẫn giữ nguyên; 33 dropdown đã có trước session này chưa được chuyển sang cơ chế phạm vi dưới đây.

- Phạm vi lấy từ `dbo.userinfo` tại thời điểm request, sau khi xác thực JWT, phiên và user hoạt động. Không dùng `is_admin` hoặc danh sách đơn vị trong token hay request làm quyền.
- Với bảng/view có `ma_dvcs`, user thường chỉ nhận dòng có mã đơn vị khớp chính xác một trong các mã được gán. Nếu client truyền `ma_dvcs`, kết quả còn phải khớp tham số đó. Danh sách rỗng hoặc giá trị đơn vị rỗng trong dòng không cấp quyền. Admin không bị giới hạn theo danh sách được gán.
- Không dùng `dbo.inlist2` để quyết định quyền: hàm hiện cấu hình cho phép chuỗi rỗng và so khớp tiền tố. Bộ lọc quyền sử dụng từng phần tử đã tách, bỏ khoảng trắng và so khớp không phân biệt hoa thường.
- Với bảng/view không có cột đơn vị, không thể chứng minh dòng thuộc đơn vị được gán. User thường nhận HTTP 403, admin được phép truy vấn; tham số đơn vị không tồn tại được bỏ qua theo chỉ đạo. Những view này gồm `v_dmku`, `v_dmtd`, `v_dmtd2`, `v_dmtd3`, `dmtgts`, `dmmauhd30`, `v_dmtk0`, `v_dmqddvt`, `v_dmmagd`, `dmtk`, `dmpost` và nhánh `v_dmqs` của `get-dmqs`.
- Với hai dropdown procedure, user thường phải truyền một mã đơn vị khớp đơn vị được gán; admin có thể truyền đơn vị khác hoặc để trống. Procedure và fetch cursor dùng cùng transaction, sau đó rollback. Test dùng procedure giả; chưa thực thi hai procedure thật hoặc xác nhận side effect ngoài transaction.

Các kết quả `SELECT *`, quyền chức năng, phạm vi của 33 dropdown trước đó, precision numeric, request đồng thời, hiệu năng và đối soát dữ liệu chưa được nghiệm thu. Không bật cho production dựa riêng vào cơ chế này.
