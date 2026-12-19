# Spec Delta

## Purpose

Quản lý danh mục K030415 qua API AWA Next, bao gồm tra cứu, thêm, cập nhật và xóa trên PostgreSQL với hợp đồng kiểm thử được.

## ADDED Requirements

### Requirement: Truy cập K030415 yêu cầu đăng nhập

Các route K030415 SHALL yêu cầu token hợp lệ và người dùng đã đăng nhập. Theo quyết định của người dùng, change này không kiểm tra quyền menu theo hành động.

#### Scenario: Thiếu token

- **WHEN** request gọi một route K030415 không có token hợp lệ
- **THEN** hệ thống từ chối request theo hợp đồng lỗi xác thực AWA Next

#### Scenario: Người dùng đã đăng nhập

- **WHEN** request có token hợp lệ
- **THEN** hệ thống xử lý route mà không yêu cầu thêm quyền menu

### Requirement: Đọc một dòng K030415

Route `GET /k030415/get` SHALL yêu cầu `tk` dài tối đa 16 ký tự, trả dòng tương ứng từ view K030415 khi tồn tại và trả lỗi không tìm thấy khi không có dòng.

#### Scenario: Tìm thấy dòng

- **WHEN** request có `tk` hợp lệ khớp một dòng
- **THEN** response thành công chứa dòng view đó trong envelope API AWA Next

#### Scenario: Thiếu khóa hoặc không tìm thấy

- **WHEN** request thiếu `tk` hoặc không có dòng khớp
- **THEN** hệ thống trả lỗi validation hoặc `VALIDATE004` khi không tìm thấy, không trả thành công giả

### Requirement: Tìm kiếm K030415 an toàn và phân trang

Route `PUT /k030415/search` SHALL tìm trên `tk` và `ten_nh`, trả `rows` cùng `total`, mặc định `limit=10`, `skip=0`, sắp xếp `tk ASC, ten_nh ASC`, giới hạn search text 256 ký tự, `limit` tối đa 1000, `skip` tối đa 1.000.000, giới hạn `select`/`sort` vào cột của view đã xác minh và bind mọi giá trị tìm kiếm.

#### Scenario: Tìm kiếm có kết quả

- **WHEN** request gửi search text cùng phân trang hợp lệ
- **THEN** hệ thống tìm theo `tk`/`ten_nh` và trả tổng số dòng cùng trang kết quả

#### Scenario: Không có kết quả

- **WHEN** search text không khớp dòng nào
- **THEN** response thành công trả `total` bằng 0 và `rows` rỗng

#### Scenario: Định danh tìm kiếm không hợp lệ

- **WHEN** `select` hoặc `sort` chứa cột không có trong allowlist của view
- **THEN** hệ thống từ chối đầu vào và không đưa định danh đó vào SQL

#### Scenario: Phân trang hoặc search text ngoài giới hạn

- **WHEN** search text dài hơn 256 ký tự, `limit` lớn hơn 1000 hoặc `skip` lớn hơn 1.000.000
- **THEN** hệ thống trả `VALIDATE002` và không chạy truy vấn không giới hạn

#### Scenario: Search text chứa ký tự đặc biệt

- **WHEN** search text chứa ký tự `%`
- **THEN** giá trị được bind và `%` được xử lý như ký tự tìm kiếm literal, không mở rộng thành wildcard do input

### Requirement: Thêm dòng K030415

Route `POST /k030415/add` SHALL yêu cầu `tk`, `tk_nh`, `ten_nh`; giới hạn `tk` 16 ký tự, `tk_nh` 24 ký tự và `ten_nh` 254 ký tự theo domain PostgreSQL đã xác minh; ghi `status='1'`, từ chối khóa đã tồn tại và ghi actor lấy từ token xác thực. Controller legacy cho phép `tk` đến 50 ký tự nhưng domain DB chỉ nhận tối đa 16; API mới từ chối sớm theo giới hạn DB.

#### Scenario: Thêm mới hợp lệ

- **WHEN** request có đủ trường bắt buộc và `tk` không tồn tại
- **THEN** hệ thống thêm dòng, ghi audit và trả data `successful`

#### Scenario: Trường bắt buộc thiếu hoặc khóa trùng

- **WHEN** request thiếu trường bắt buộc hoặc `tk` đã tồn tại
- **THEN** hệ thống trả lỗi validation (`VALIDATE001` hoặc `VALIDATE003`) tương ứng và không thêm dòng

### Requirement: Cập nhật dòng K030415

Route `PUT /k030415/update` SHALL yêu cầu `old_tk` và `new_tk` dài tối đa 16 ký tự, chỉ cập nhật dòng nguồn đang tồn tại, từ chối khóa đích đã được dòng khác sử dụng và chỉ ghi các trường tùy chọn được gửi. Các trường văn bản được ghi SHALL tuân theo giới hạn domain PostgreSQL đã xác minh.

#### Scenario: Cập nhật hợp lệ

- **WHEN** dòng nguồn tồn tại và khóa đích chưa thuộc dòng khác
- **THEN** hệ thống cập nhật dòng, ghi actor xác thực cùng audit và trả data `successful`

#### Scenario: Nguồn không tồn tại hoặc khóa đích trùng

- **WHEN** dòng nguồn không tồn tại hoặc khóa đích đã tồn tại ở dòng khác
- **THEN** hệ thống trả `VALIDATE003` và không thay đổi dữ liệu

### Requirement: Xóa dòng K030415 có kiểm tra tham chiếu

Route `DELETE /k030415/delete` SHALL yêu cầu `tk` dài tối đa 16 ký tự, chỉ xóa khi kiểm tra tham chiếu trả status cho phép và phải coi xóa không ảnh hưởng dòng nào là thất bại. Kiểm tra tham chiếu SHALL bao gồm `dbo.cdtk.tk` theo quyết định của người dùng, dù routine hiện tại loại bảng này khỏi danh sách toàn cục.

#### Scenario: Xóa được phép

- **WHEN** dòng tồn tại và kiểm tra tham chiếu trả status bằng 0
- **THEN** hệ thống xóa dòng, ghi audit và trả data `successful`

#### Scenario: Dòng đang được tham chiếu hoặc không tồn tại

- **WHEN** kiểm tra tham chiếu không cho phép xóa hoặc thao tác xóa không ảnh hưởng dòng nào
- **THEN** hệ thống trả `ACTION003` và không báo thành công

#### Scenario: Dòng được tham chiếu từ cdtk

- **WHEN** `dbo.cdtk.tk` chứa mã `tk` cần xóa
- **THEN** hệ thống chặn xóa và trả `ACTION003`

### Requirement: Thao tác ghi và audit là nguyên tử

Các thao tác add, update và delete SHALL ghi thay đổi dữ liệu và audit trong cùng transaction; actor audit SHALL lấy từ identity đã xác thực, không tin `user_name` do client gửi.

#### Scenario: Audit thất bại

- **WHEN** ghi audit thất bại trong một thao tác ghi
- **THEN** transaction rollback thay đổi dữ liệu và trả lỗi
