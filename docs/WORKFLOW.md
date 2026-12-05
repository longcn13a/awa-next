# Quy trình session và nghiệm thu

## Bắt đầu session

1. Đọc `../AGENTS.md` của AWA Next, `PROGRESS.md`, mục mới nhất của `SESSION_LOG.md`; đọc kế hoạch và nghiệp vụ liên quan. Kiểm tra các chỉ dẫn áp dụng, trạng thái Git và thay đổi chưa commit.
2. Chọn đầu việc ưu tiên, xác định phạm vi và các phụ thuộc/caller. Nếu có bất đồng giữa tài liệu với trạng thái thực tế, xác minh code và cập nhật tài liệu; không xóa lịch sử để che sai khác.
3. Không ghi secrets hoặc dữ liệu nhạy cảm vào tài liệu, fixture, log hay câu trả lời. Môi trường ghi DB phải được xác nhận và có quyền phù hợp.

## Thực hiện mỗi chức năng

1. Lập hồ sơ endpoint: route/method, caller, xác thực, input, output/error, service, SQL/routine, DB, audit, dữ liệu và test hiện có.
2. Ghi quy tắc đã chứng minh, tình huống biên, điểm chưa rõ và quyết định cần người phụ trách xác nhận. Xác định tác động API/FE và tương thích dữ liệu.
3. Thiết kế transaction, decimal, thời gian, NULL, filter, quyền theo đơn vị, audit và xử lý trùng theo nghiệp vụ. Giữ mọi bước của một thao tác trên cùng nguồn dữ liệu được xác định.
4. Thực hiện thay đổi nhỏ, có kiểm thử có ý nghĩa. Test mock để kiểm tra nhánh, integration DB thật cho commit/rollback và routine; thêm API contract, quyền và đối soát dữ liệu tùy luồng.
5. Ghi lại lệnh, môi trường, kết quả, fixture và hạn chế. Không sử dụng dữ liệu production làm fixture; không coi EXPLAIN là đối soát kết quả hoặc benchmark.
6. Chỉ đánh dấu hoàn thành khi có bằng chứng đáp ứng Definition of Done và người phụ trách nghiệp vụ xác nhận những điểm cần xác nhận.

## Definition of Done theo luồng

- Có mapping route/caller/contract, quy tắc nghiệp vụ, quyền và phạm vi đơn vị; mọi khác biệt được phê duyệt và ghi nhận.
- Xử lý input không tin cậy an toàn; không tiết lộ dữ liệu nhạy cảm; audit đạt yêu cầu.
- Nếu có ghi DB: kiểm thử thành công, lỗi, commit, rollback, ảnh hưởng số dòng và tính toàn vẹn; ghi rõ những tình huống đồng thời chưa giải quyết.
- Đối soát đầu ra trên dữ liệu đại diện, bao gồm tiền, ngày, NULL, Unicode và báo cáo khi liên quan; kết quả sai lệch có người xử lý.
- Test tự động phù hợp, lint/typecheck/build, review bảo mật, quan sát và tài liệu được cập nhật. Các điểm không chạy được phải ghi rõ và chưa đánh dấu đạt.

## Kết thúc session

Sau mỗi request của người dùng, kể cả request chỉ hỏi trạng thái hoặc thay đổi tài liệu, báo cáo kết quả trước khi kết thúc lượt. Nêu rõ việc đã làm, file/phạm vi ảnh hưởng, kiểm thử và kết quả, phần chưa xác minh hoặc bị chặn; kết thúc bằng 1–3 việc tiếp theo cụ thể và ưu tiên. Với request nhiều phần, nêu trạng thái từng phần; không mô tả phần chưa kiểm thử/nghiệm thu là hoàn tất.

Cập nhật `PROGRESS.md`: trạng thái, bằng chứng, rủi ro, quyết định chờ và 1–3 bước tiếp theo. Thêm đầu mục mới ở `SESSION_LOG.md`: ngày, mục tiêu, file, hành động, lệnh/kết quả, chưa kiểm thử, hạn chế, bước tiếp. Khi một module đã có nhiều bằng chứng, tạo tài liệu riêng và liên kết trong bảng tiến độ; giữ log ngắn, truy xuất được. Không đánh dấu % tùy ý.

Mẫu log:

```text
## YYYY-MM-DD — Tên công việc
- Mục tiêu / phạm vi:
- Thay đổi / đường dẫn:
- Kiểm thử / kết quả / môi trường:
- Chưa kiểm thử / rủi ro:
- Quyết định hoặc input còn chờ:
- Bước tiếp theo:
```
