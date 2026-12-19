# Tasks

## 1. Hoàn tất nguồn và quy tắc nghiệp vụ

- [x] 1.1 Lấy định nghĩa đầy đủ của `ChangeOrIncludeTK` và các routine phụ thuộc, cấu hình `dmdm` cho `dmtk0`, cùng định nghĩa `smdm_update_search` từ nguồn chỉ đọc được cấp phép; ghi nguồn/phiên bản và sơ đồ bảng đọc/ghi, callback, search, audit, trạng thái kết quả vào `design.md`, xác nhận không đọc hoặc ghi dữ liệu production.
- [x] 1.2 Xác định từ nguồn đã kiểm chứng cách xử lý mã cũ/mới trùng hoặc tương đương, mã đích đã tồn tại, ràng buộc cấp tài khoản `tk_me`, hàm gọi lại và trạng thái từ chối/lỗi; nếu nguồn không kết luận được thì lấy quyết định của chủ nghiệp vụ và cập nhật `specs/account-catalog/spec.md` cùng `design.md` trước khi triển khai.
- [x] 1.3 Đối chiếu hợp đồng API cuối cùng và quyền `edit` menu `02.19.01` đã chọn với kỳ vọng phía client; ghi lại mọi khác biệt tương thích đã được duyệt trong artifacts.

## 2. Triển khai API và thao tác dữ liệu nguyên tử

- [x] 2.1 Thêm `PUT /k021901/replace` với xác thực token, quyền `edit` menu `02.19.01` và validation đã xác minh; thêm HTTP test cho chưa xác thực, thiếu quyền, có quyền, trường bắt buộc và giới hạn 16 ký tự; xác nhận request bị từ chối không ghi dữ liệu.
- [x] 2.2 Cài đặt các cập nhật `dmtk0`, bảng tham chiếu và trường tìm kiếm đã xác minh trong repository bằng tham số SQL và identifier lấy từ metadata đã kiểm tra; thêm test cho thay mã, xung đột, cấu hình không hỗ trợ/mơ hồ, hàm gọi lại và routine từ chối.
- [x] 2.3 Thực hiện mọi cập nhật bắt buộc và audit trong cùng transaction, lấy actor từ identity đã xác thực; thêm integration test chứng minh commit khi thành công và rollback toàn bộ khi cập nhật hoặc audit lỗi.

## 3. Kiểm chứng contract và bằng chứng nghiệm thu

- [x] 3.1 Bổ sung route vào kiểm tra độ bao phủ K02 và tạo lại artifacts OpenAPI/Postman; xác minh hợp đồng sinh ra có request, cách áp dụng quyền, response và lỗi đã duyệt.
- [x] 3.2 Chạy HTTP/unit test liên quan, integration PostgreSQL trên database dùng một lần, `npm run typecheck`, `npm run build` và `openspec validate --all`; ghi chính xác lệnh/kết quả, phân biệt integration synthetic với đối soát dữ liệu nghiệp vụ.
- [x] 3.3 Đối soát việc thay mã và mọi ảnh hưởng tham chiếu/trường tìm kiếm đã xác minh trên dữ liệu phi production đại diện được chủ nghiệp vụ duyệt; ghi sai lệch và xác nhận của chủ nghiệp vụ trước khi đánh dấu nghiệm thu nghiệp vụ.

## Workflow follow-up

- Rà soát phần triển khai và bằng chứng kiểm chứng trước khi yêu cầu archive change.
- Không archive khi còn blocker nguồn/nghiệp vụ; không kết luận nghiệm thu chỉ dựa trên mock hoặc test synthetic.
