# Spec Delta

## Purpose

Quản lý danh mục tài khoản và hỗ trợ thay mã tài khoản cùng các tham chiếu được cấu hình, theo hành vi đã xác minh và quyền truy cập được cấp.

## ADDED Requirements

### Requirement: Thay mã tài khoản yêu cầu quyền sửa danh mục

API thay mã tài khoản SHALL yêu cầu xác thực và quyền `edit` cho menu `02.19.01` trước khi thay đổi dữ liệu.

#### Scenario: Yêu cầu chưa xác thực
- **WHEN** yêu cầu gọi API thay mã không có token hợp lệ
- **THEN** yêu cầu bị từ chối và dữ liệu không bị thay đổi

#### Scenario: Người dùng không có quyền sửa
- **WHEN** người dùng đã đăng nhập nhưng không có quyền `edit` trên menu `02.19.01` gọi API thay mã
- **THEN** yêu cầu bị từ chối và dữ liệu không bị thay đổi

#### Scenario: Người dùng có quyền sửa
- **WHEN** người dùng đã đăng nhập và có quyền `edit` trên menu `02.19.01` gọi API thay mã
- **THEN** yêu cầu được chuyển sang bước kiểm tra đầu vào và xử lý thay mã

### Requirement: Thay mã tài khoản kiểm tra input theo contract

API SHALL yêu cầu các trường `old_tk0`, `new_tk0`, `tk_me`; `old_tk0` và `new_tk0` không được dài quá 16 ký tự.

#### Scenario: Thiếu trường bắt buộc hoặc mã quá dài
- **WHEN** yêu cầu thiếu một trường bắt buộc hoặc `old_tk0`/`new_tk0` dài hơn 16 ký tự
- **THEN** yêu cầu bị từ chối trước khi thay đổi dữ liệu

### Requirement: Từ chối thay mã nếu mã cũ và mã mới giống nhau

API SHALL từ chối yêu cầu khi `old_tk0` và `new_tk0` giống nhau trước khi thực hiện bất kỳ thao tác ghi nào.

#### Scenario: Mã cũ trùng mã mới
- **WHEN** `old_tk0` bằng `new_tk0`
- **THEN** API trả lỗi validation và không thay đổi tài khoản, số dư, tham chiếu, trường tìm kiếm hoặc audit

### Requirement: Từ chối thay mã khi tài khoản nguồn không tồn tại

API SHALL trả lỗi not found nếu không tồn tại tài khoản `old_tk0`, trước khi thực hiện bất kỳ thao tác ghi nào.

#### Scenario: Mã tài khoản nguồn không tồn tại
- **WHEN** không tìm thấy `old_tk0` trong danh mục tài khoản
- **THEN** API trả lỗi not found và không thay đổi tài khoản, số dư, tham chiếu, trường tìm kiếm hoặc audit

### Requirement: Giữ cấp cha của mã đích đã tồn tại

Khi mã đích đã tồn tại, API SHALL giữ nguyên giá trị `tk_me` hiện tại của mã đích; không áp dụng `tk_me` trong yêu cầu lên mã đích đó.

#### Scenario: Hợp nhất vào mã đích đã tồn tại
- **WHEN** mã đích tồn tại và yêu cầu có `tk_me` khác cấp cha hiện tại của mã đích
- **THEN** quá trình hợp nhất không thay đổi cấp cha hiện tại của mã đích

### Requirement: Gộp số dư theo khóa nhóm có giá trị NULL

Khi hợp nhất số dư, API SHALL xem các giá trị `NULL` trong cùng một cột khóa nhóm là tương đương giữa số dư nguồn và đích, phù hợp với ngữ nghĩa `GROUP BY`.

#### Scenario: Khóa nhóm NULL trùng nhau
- **WHEN** số dư mã nguồn và mã đích có cùng các giá trị khóa nhóm, bao gồm một hay nhiều giá trị `NULL`
- **THEN** số dư được cộng gộp vào một nhóm của mã đích và không bị mất hoặc nhân đôi

### Requirement: Thay mã chỉ trả thành công sau khi thay đổi được chấp nhận

API SHALL áp dụng các thay đổi tài khoản, tham chiếu và trường tìm kiếm đã được xác minh như một thao tác nguyên tử; phản hồi thành công SHALL chỉ được gửi sau khi cập nhật và audit bắt buộc hoàn tất.

#### Scenario: Thay mã được chấp nhận
- **WHEN** yêu cầu hợp lệ được xử lý và mọi cập nhật cùng audit bắt buộc hoàn tất
- **THEN** API trả hợp đồng thành công `200` với `data: "successful"` và các thay đổi đã commit

#### Scenario: Cập nhật hoặc audit thất bại
- **WHEN** một cập nhật bắt buộc hoặc audit thất bại trong thao tác thay mã
- **THEN** toàn bộ thay đổi của thao tác được rollback và API không trả phản hồi thành công

#### Scenario: Routine từ chối vì xung đột
- **WHEN** logic kiểm tra thay mã xác định trạng thái tương ứng status `1`
- **THEN** API trả lỗi xung đột và không ghi dữ liệu

#### Scenario: Cần xác nhận xóa tài khoản con
- **WHEN** logic thay mã xác định trạng thái tương ứng status `2`
- **THEN** API trả lỗi yêu cầu xác nhận và không xóa tài khoản con hoặc ghi thay đổi thay mã
