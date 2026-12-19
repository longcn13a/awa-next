# Spec Delta

## Purpose

Định nghĩa bề mặt API K03 của AWA Next theo 68 route legacy đã đăng ký, với contract từng module được xác minh trước khi migrate để bảo đảm client tiếp tục sử dụng đúng hành vi đã chốt.

## ADDED Requirements

### Requirement: Phủ đủ route K03

AWA Next SHALL cung cấp đủ method/path trong inventory K03 dưới đây; không được bỏ route chỉ vì chưa tìm thấy caller trong repository.

#### Scenario: Inventory routes được đăng ký

- **WHEN** ứng dụng và OpenAPI được kiểm tra sau migration
- **THEN** mỗi method/path trong inventory xuất hiện trong AWA Next đúng một lần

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

### Requirement: Bảo vệ API K03 bằng token và đăng nhập

Tất cả route K03 SHALL yêu cầu token hợp lệ và người dùng đã đăng nhập; theo quyết định của người dùng, không kiểm tra thêm quyền menu/action.

#### Scenario: Request không xác thực

- **WHEN** request gọi route K03 mà thiếu token hợp lệ hoặc phiên đăng nhập
- **THEN** hệ thống từ chối request theo hợp đồng xác thực AWA Next

#### Scenario: Người dùng đã đăng nhập

- **WHEN** request gọi route K03 với token hợp lệ và phiên đăng nhập
- **THEN** hệ thống không yêu cầu thêm quyền menu/action trước khi xử lý

### Requirement: Giữ contract từng route

AWA Next SHALL giữ method, path, input, validation, response, lỗi và kết quả nghiệp vụ đã xác minh cho từng route; khác biệt được chấp nhận SHALL được ghi rõ trước implementation.

#### Scenario: Request hợp lệ

- **WHEN** client gửi request hợp lệ theo contract đã ghi nhận của một route K03
- **THEN** response và tác dụng nghiệp vụ khớp contract đó

#### Scenario: Input hoặc kết quả nghiệp vụ không hợp lệ

- **WHEN** client gửi input sai hoặc nghiệp vụ từ chối thao tác theo contract của route
- **THEN** hệ thống trả lỗi tương ứng và không báo thành công giả

#### Scenario: Lỗi DB hoặc audit K030124

- **WHEN** truy vấn ghi K030124 hoặc audit bắt buộc thất bại
- **THEN** hệ thống trả lỗi dịch vụ `503`; nếu audit thất bại, toàn bộ thay đổi `cdku` của request được rollback thay vì trả thành công giả như legacy

### Requirement: Truy vấn và ghi dữ liệu an toàn

Các route K03 truy cập PostgreSQL SHALL bind giá trị đầu vào, kiểm soát identifier động và giữ các ghi nghiệp vụ/audit nguyên tử khi audit là một phần của thao tác.

#### Scenario: Giá trị do client cung cấp

- **WHEN** input route được dùng trong truy vấn PostgreSQL
- **THEN** giá trị được bind; tên bảng, cột hoặc sort chỉ được chọn từ allowlist đã xác minh

#### Scenario: Audit thất bại

- **WHEN** route ghi dữ liệu và audit bắt buộc thất bại
- **THEN** transaction rollback các thay đổi của thao tác đó và response không báo thành công

### Requirement: Duy nhất tỷ giá theo tiền tệ, năm và kỳ

K030625 SHALL duy trì tối đa một bản ghi cho mỗi khóa `(ma_nt, nam, ky)`, xem các giá trị `NULL` trong khóa là bằng nhau. Khi migration gặp bản ghi trùng, SHALL giữ bản có `stt_rec` thấp nhất; nếu nhiều bản cùng thấp nhất, migration SHALL thất bại và rollback thay vì xóa tùy ý.

#### Scenario: Dọn bản ghi trùng khi migration

- **WHEN** migration được áp dụng cho một nhóm có cùng `(ma_nt, nam, ky)` và `stt_rec` thấp nhất là duy nhất
- **THEN** chỉ bản ghi có `stt_rec` thấp nhất được giữ lại và database ngăn tạo thêm bản ghi cùng khóa

#### Scenario: Nhiều bản ghi đồng hạng thấp nhất

- **WHEN** một nhóm trùng có nhiều bản ghi cùng `stt_rec` thấp nhất
- **THEN** migration thất bại và rollback, không tự chọn bản ghi để xóa

#### Scenario: Ghi trùng qua API

- **WHEN** thao tác K030625 tạo khóa đã tồn tại, kể cả khi xảy ra đồng thời với thao tác khác
- **THEN** request bị trả lỗi duplicate và không tạo thêm bản ghi
