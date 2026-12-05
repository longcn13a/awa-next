# Quy tắc coding AWA Next

Áp dụng cho code mới trong `awa-next/`, cùng với chỉ dẫn người dùng và `../AGENTS.md` của AWA Next. Quy tắc là yêu cầu review; các công cụ tự động chỉ được coi là đã áp dụng khi có cấu hình và chạy đạt. Tài liệu này chọn lọc, diễn giải theo dự án, không sao chép nguyên bộ rule bên ngoài. Cập nhật khi có bằng chứng/ADR và ghi thay đổi trong session log.

## Kiến trúc và thay đổi

Khi migrate code/API từ `awa-be`, trước khi implement phải giải thích luồng và hợp đồng đã xác minh, gồm validation, quyền, nghiệp vụ, dữ liệu, transaction, lỗi và tác động tới caller. Chủ động đề xuất và thực hiện refactor, tối ưu hiệu năng phù hợp phạm vi; đo hoặc đối chiếu khi có điều kiện và báo giới hạn. Không sao chép lỗi API cũ đã chứng minh: cảnh báo, sửa nguyên nhân, test hành vi đúng và ghi rõ thay đổi contract/ảnh hưởng client. Với hành vi nghi lỗi nhưng chưa rõ nghiệp vụ, nêu bằng chứng và giới hạn thay vì tự suy đoán.

1. Trước khi sửa, lần theo request, caller, quyền, data, SQL/routine, test và hiệu ứng phụ. Một thay đổi tập trung vào luồng được yêu cầu; không refactor lan rộng, không đổi contract ngầm; ghi nhận các thay đổi cần thiết để sửa lỗi API đã chứng minh.
2. Chia theo module nghiệp vụ; controller chỉ xử lý giao thức và validation, service thực hiện use case, adapter chịu trách nhiệm DB/tích hợp. Không đưa SQL vào controller; tránh phụ thuộc vòng và logic nghiệp vụ ẩn trong middleware.
3. Không thêm abstraction/dependency, cache, queue hay microservice khi chưa có nhu cầu và cách kiểm thử. Ghi ADR cho thay đổi ảnh hưởng contract, dữ liệu, bảo mật hoặc vận hành.
4. Không che lỗi bằng `catch` rỗng, giá trị mặc định giả thành công hoặc trả lỗi kỹ thuật kèm dữ liệu nhạy cảm cho client. Chỉ chuyển đổi lỗi tại ranh giới phù hợp; giữ nguyên nguyên nhân an toàn cho điều tra.

## TypeScript và Node.js

5. Dùng `strict`, mô hình hóa các trường optional/null rõ ràng; hạn chế `any`, dùng `unknown` rồi kiểm tra ở ranh giới. Type assertion chỉ khi có cơ sở và review được.
6. Validate input từ HTTP, job, file, config và dịch vụ ngoài lúc chạy; TypeScript không kiểm tra request runtime. Áp dụng giới hạn độ dài, số phần tử, pagination và format theo nghiệp vụ; từ chối trường không hợp lệ theo contract được duyệt.
7. Không thực hiện tính CPU lớn hoặc I/O đồng bộ trên event loop của API. Tác vụ báo cáo/tính toán lớn cần đo và cân nhắc worker; giới hạn thời gian, memory, retry và đồng thời.
8. Với async, luôn `await` hoặc xử lý rejection có chủ đích; giải phóng tài nguyên bằng `finally`. Không dùng `Promise.all` không giới hạn với dữ liệu đầu vào không giới hạn. Bổ sung timeout/cancellation cho I/O khi thư viện hỗ trợ.
9. Đọc config qua cơ chế tập trung được validate tại startup; fail rõ nếu thiếu cấu hình bắt buộc. Không commit secrets; không mặc định bí mật có giá trị thật hoặc log chúng.

## Bảo mật API

10. Mặc định từ chối; ngoại lệ public phải khai báo rõ, review và có test. Kiểm tra xác thực và quyền trên từng request, chức năng, đối tượng và phạm vi đơn vị; ID do client gửi không chứng minh quyền.
11. Phân biệt authentication và authorization; không tin quyền do client cung cấp. Quyền quản trị, sửa quyền, báo cáo, export, job và quyền truy cập chéo đơn vị phải có test cho phép/từ chối.
12. Nếu hệ thống tự lưu mật khẩu, dùng password hashing thích hợp như Argon2id với cấu hình được rà soát theo hướng dẫn hiện hành; không mã hóa có thể giải mã hay log mật khẩu. Migration mật khẩu cũ phải có thiết kế chuyển đổi riêng.
13. Dùng TLS, secret manager theo môi trường, chính sách phiên và khả năng thu hồi. Chống brute force/rate limit, cấu hình proxy/CORS theo môi trường; không xem CORS là xác thực. CSRF phụ thuộc cơ chế xác thực, không bật/tắt máy móc.
14. Không log token, password, secret, dữ liệu cá nhân hoặc payload đầy đủ không cần thiết; redaction là mặc định. Error gửi ra ngoài không chứa stack, SQL, credential hoặc cấu hình.

## SQL, transaction và nghiệp vụ tài chính

Khi chuyển stored procedure/function vào code, trước khi viết implementation phải giải thích logic đã kiểm chứng cho người dùng: mục đích, caller, đầu vào/đầu ra, nhánh xử lý, bảng đọc/ghi, transaction, routine lồng và tác dụng phụ. Cảnh báo sớm lỗi thực thi, logic nghi sai, lỗi bị nuốt hoặc rollback không đầy đủ; nêu bằng chứng, ảnh hưởng, hướng xử lý và điểm chưa xác minh. Không cần chờ xác nhận để tiếp tục các bước đã được yêu cầu.

Ưu tiên hiệu năng trong thiết kế migration: giảm lượt truy vấn và dữ liệu không cần thiết, xem xét xử lý theo tập hợp, index hiện có, kích thước dữ liệu và chi phí transaction. So sánh plan/thời gian cũ và mới trong môi trường thử phù hợp khi khả thi, nêu dữ liệu, điều kiện đo và giới hạn; nếu chưa đo được phải báo rõ. Không đánh đổi tính đúng đắn, hợp đồng, bảo mật hoặc tự ý thay schema/locking để tối ưu.

15. Bind mọi giá trị SQL; tên cột/bảng/sort không bind được phải map qua allowlist cố định, không nối input. Kiểm tra SQL động bên trong stored procedure; tài khoản DB theo quyền tối thiểu.
16. Một thao tác ghi phải xác định DB nguồn, ranh giới transaction, kết quả số dòng, lỗi, commit/rollback và audit. Dùng cùng transaction/client khi cần tính nguyên tử; không kiểm tra trên DB này rồi ghi DB khác.
17. Không dùng `number` JS cho tính tiền chính xác nếu không có phương án xác nhận; dùng decimal hoặc quy ước số nguyên phù hợp. Định nghĩa precision, scale, làm tròn và contract với FE; test giá trị biên và đối chiếu hệ cũ.
18. Làm rõ ngày nghiệp vụ, timezone, NULL, Unicode, collation và phân trang ổn định; không giả định semantics SQL Server bằng PostgreSQL. Kiểm tra signature routine, overload, cursor và side effect trên connection.
19. Không tự ý đổi schema, constraint hoặc locking khi chưa được yêu cầu. Người dùng đã cho phép riêng K020101 nghiên cứu và thử giải pháp đồng thời trên database test; chưa cho phép thay schema production. Phạm vi migration cũ khác vẫn tạm hoãn theo yêu cầu lịch sử. Ghi rủi ro, đánh giá và kiểm thử theo chỉ đạo trước production.
20. Audit phải ghi đúng ai/làm gì/đối tượng/thời điểm/kết quả phù hợp yêu cầu, tránh chứa bí mật. Không coi log kỹ thuật là audit nghiệp vụ; không báo thành công nếu bước bắt buộc thất bại.

## Test, review và vận hành

21. Test hành vi và rủi ro, không chỉ test implementation. Cho luồng ghi: test success, validation, quyền, lỗi DB, rollback, số dòng, audit; có integration PostgreSQL thật khi ảnh hưởng DB. Mock không thay thế test DB.
22. Bổ sung contract test cho route, input/output/error, quyền và compatibility. Dùng dữ liệu thử phi nhạy cảm; không khẳng định hiệu năng, production readiness hoặc đúng số liệu khi chưa đo/đối soát.
23. Trước khi hoàn tất chạy các kiểm tra phù hợp: typecheck, lint khi đã cấu hình, test, build, audit dependency; ghi kết quả và phần không chạy. CI phải chạy các bước bắt buộc một cách nhất quán khi được thiết lập.
24. Có log/metrics/trace an toàn, health phân biệt liveness/readiness, shutdown và giới hạn kết nối. Đo p95/p99, pool và truy vấn trước khi tối ưu; không đặt con số hiệu năng không có bằng chứng.
25. Session mới đọc tiến độ/log; session kết thúc cập nhật file, lệnh, kết quả, rủi ro và bước tiếp theo theo `WORKFLOW.md`. Không đánh dấu đạt khi chưa có bằng chứng.

## Nguồn GitHub đã tham khảo và cách áp dụng

| Nguồn | Chọn lọc áp dụng | Phạm vi / lưu ý |
|---|---|---|
| [NestJS TypeScript starter](https://github.com/nestjs/typescript-starter) | Tách source/test, build, test, lint và quản lý package | Starter không phải bộ quy tắc bảo mật; phiên bản và tool phải kiểm tra tương thích thực tế. |
| [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices) | Cấu trúc module, xử lý lỗi, cấu hình và test | Nguồn cộng đồng, áp dụng có chọn lọc; ưu tiên tài liệu chính thức khi khác nhau. |
| [OWASP Authorization Cheat Sheet](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Authorization_Cheat_Sheet.md) | Mặc định từ chối và kiểm tra quyền trên đối tượng/request | Cần mô hình quyền/đơn vị riêng của AWA. |
| [OWASP SQL Injection Prevention](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.md) | Parameter binding và allowlist identifier | Kiểm tra cả SQL động bên trong routine. |
| [OWASP Password Storage](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Password_Storage_Cheat_Sheet.md) | Hash mật khẩu bằng thuật toán chậm, có salt | Kiểm tra hướng dẫn mới nhất khi thực hiện và benchmark tham số phù hợp. |
| [OWASP Database Security](https://github.com/OWASP/CheatSheetSeries/blob/master/cheatsheets/Database_Security_Cheat_Sheet.md) | Quyền tối thiểu, tách secret và bảo vệ kết nối | Cấu hình cụ thể phụ thuộc môi trường. |

Chưa cài hoặc sao chép rule/agent bên thứ ba, chưa chạy lint hay quét security. Lint/CI và các quy tắc kiểm tra tự động sẽ được cấu hình và nghiệm thu khi có Node/npm.
