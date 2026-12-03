<!-- SPDX-License-Identifier: Apache-2.0 -->
# Giao việc, nộp và duyệt sản phẩm

Trang này trình bày cách giao công việc, nộp sản phẩm và duyệt sản phẩm trên giao diện tại `/apps/kpi/`. Cách làm theo mục 2 đến mục 4 Chương V và mục 2 Chương VIII của sổ tay hướng dẫn của Bộ Nội vụ, như ở trang [Căn cứ pháp lý](legal-basis.md).

## Xác định người đánh giá

Người đánh giá của mỗi công chức được xác định theo Điều 10 Nghị định 335/2025/NĐ-CP:

- Trưởng phòng đánh giá chuyên viên và phó trưởng phòng của phòng mình.
- Giám đốc đánh giá trưởng phòng và phó giám đốc.
- Người đứng đầu cơ quan quản lý công chức đánh giá Giám đốc. Ví dụ, Chủ tịch Ủy ban nhân dân tỉnh đánh giá Giám đốc Sở.

Đơn vị gốc của cơ quan ghi cơ quan quản lý ở cột `managed_by`. Cơ quan quản lý chỉ có người đứng đầu. Người này có role `kpi.cap-tren`, không có vị trí việc làm, không có phiếu và không được tính điểm trong ứng dụng. Khi chưa khai báo cơ quan quản lý, Giám đốc không có người đánh giá, nên phiếu của Giám đốc không xác nhận được và tháng đó không khóa được.

Người đánh giá giao công việc, duyệt sản phẩm và xử lý đề xuất của công chức mà mình đánh giá. Trên giao diện, trưởng phòng làm việc này ở trang Công việc của phòng. Giám đốc và người đứng đầu cơ quan quản lý làm việc này ở trang Công việc đã giao. Người đứng đầu cơ quan quản lý không có các trang cá nhân.

## Công chức

- Trang Công việc của tôi liệt kê công việc được giao, nhận thêm và đột xuất của từng kỳ. Bấm vào một dòng để mở trang chi tiết.
- Để báo xong, công chức nhập số lượng hoàn thành, chọn file sản phẩm rồi bấm Báo xong. File được quét mã độc trước khi nộp và được tự chia sẻ cho người duyệt. File có mã độc thì không nộp được và công việc giữ nguyên.
- Khi không làm được, công chức bấm Báo không làm được và ghi lý do. Theo mục 2 Chương V của sổ tay, công việc này vẫn tính vào tổng nhiệm vụ được giao của công chức nhưng không tính vào kết quả hoàn thành.
- Khi người duyệt yêu cầu làm lại, công việc quay về bước thực hiện. Lý do làm lại hiện trong lịch sử xử lý.
- Để đăng ký công việc phát sinh, công chức ghi nội dung, sản phẩm đầu ra, số lượng, hạn và lý do. Công việc chỉ vào bảng điểm sau khi người đánh giá chấp nhận.
- Khung Nhật ký công việc trên trang chi tiết dùng để ghi nội dung và số giờ đã làm trong ngày.

## Người đánh giá

- Giao công việc theo danh mục, ngoài danh mục hoặc quy đổi theo giờ. Công việc theo danh mục lấy hệ số của danh mục đã phê duyệt. Công việc ngoài danh mục có hệ số tạm và lý do. Công việc quy đổi theo giờ có hệ số bằng số giờ chia số giờ làm một sản phẩm chuẩn.
- Duyệt sản phẩm: mở file của lần nộp rồi chọn Đạt hoặc Làm lại. Làm lại phải ghi lý do. Theo mục 4 Chương V của sổ tay, mỗi lần làm lại bị trừ 25% điểm chất lượng. Mỗi ngày chậm bị trừ 25% điểm tiến độ, theo cách hiểu 1 ở trang [Căn cứ pháp lý](legal-basis.md). Người duyệt có thể xác nhận nguyên nhân khách quan về tiến độ hoặc về chất lượng, khi đó phần tương ứng không bị trừ.
- Xử lý công việc không làm được: chuyển cho công chức khác hoặc giữ người làm kèm lý do. Người nhận lại được tính là nhận thêm nhiệm vụ, ngoài tổng nhiệm vụ được giao ban đầu.
- Duyệt đề xuất công việc phát sinh: chấp nhận hoặc từ chối kèm lý do. Đề xuất được chấp nhận trở thành công việc đột xuất.
- Công việc đã lưu nhưng chưa gửi được cho người thực hiện có nút Gửi lại.
- Nhật ký công việc của người trong phòng hiện trên trang chi tiết của từng công việc.

Theo Row-Level Security (RLS), tổ chức cán bộ và lãnh đạo đọc được công việc của cả cơ quan qua API. Người đứng đầu cơ quan quản lý chỉ đọc được công việc của Giám đốc. Mỗi người chỉ giao và duyệt công việc của người mà mình đánh giá.

## Quy trình

Mỗi công việc có một quy trình `kpi.assignment` trên Operaton, file `processes/assignment.bpmn`. Quy trình gồm các bước sau:

1. Kiểm tra và mở công việc. Bước này gửi công việc cho người thực hiện và báo cho họ.
2. Thực hiện. Người thực hiện báo xong hoặc báo không làm được. Bước này có hai hẹn giờ: nhắc trước hạn lúc 8 giờ ngày trước hạn và báo quá hạn lúc 8 giờ ngày sau hạn.
3. Duyệt sản phẩm. Đạt thì quy trình kết thúc. Làm lại thì quay về bước Thực hiện.
4. Xử lý công việc không làm được. Chuyển công việc thì quy trình mở một quy trình mới cho người nhận. Giữ người làm thì quay về bước Thực hiện.

Đề xuất công việc phát sinh bắt đầu bằng bước Duyệt công việc phát sinh. Đề xuất được chấp nhận thì đi tiếp như một công việc được giao.

## Quy tắc

- Mỗi thao tác gồm hai bước. Trước hết, một hàm trong cơ sở dữ liệu kiểm tra người gọi và dữ liệu rồi lưu bản nháp. Sau khi bước trên Operaton được hoàn thành, bước tự động của quy trình mới ghi chính thức. Hoàn thành bước trên Operaton mà chưa có bản nháp thì quy trình quay lại bước cũ và dữ liệu không đổi.
- Kết quả của công việc gồm số lượng hoàn thành, ngày xong, kết quả duyệt, số lần làm lại và lý do khách quan. Các cột này không sửa thẳng được qua API, kể cả khi sửa trực tiếp trong cơ sở dữ liệu.
- Ngày xong và ngày ghi nhật ký lấy theo giờ máy chủ. Ngày do trình duyệt gửi lên bị bỏ qua.
- Báo xong phải kèm ít nhất một file, trừ sản phẩm không yêu cầu file. Mọi file phải do người báo xong tải lên và đã quét sạch mã độc. Số lượng hoàn thành không vượt số lượng giao.
- Người duyệt phải mở được mọi file của lần nộp. Trưởng phòng khác nhận mã 404 khi mở file.
- Lý do làm lại, báo không làm được, xác nhận nguyên nhân khách quan, giao ngoài danh mục, giữ người làm, đăng ký và từ chối đề xuất dài ít nhất 50 ký tự, theo bộ cấu hình.
- Công việc đã gửi cho người thực hiện thì không sửa được nội dung, số lượng, hạn và không xóa được.
- Kỳ đã tổng hợp và khóa kết quả thì không thêm, sửa hay xóa được dữ liệu của kỳ.
- Nhật ký chỉ ghi được cho công việc của mình đang ở bước Thực hiện. Tổng số giờ của một ngày không quá 24. Nhật ký không sửa được và chỉ xóa được trong ngày ghi.

## Thông báo

| Sự kiện | Trong ứng dụng | Telegram | Email |
|---|---|---|---|
| Công việc mới được giao | Có | Có | Có |
| Nộp sản phẩm chờ duyệt | Có | Có | Có |
| Báo không làm được | Có | Có | Có |
| Yêu cầu làm lại | Có | Có | Có |
| Có đề xuất chờ duyệt | Có | Có | Có |
| Nhắc trước hạn, báo quá hạn | Có | Có | Có |
| Duyệt đạt, từ chối đề xuất, giữ người làm, chuyển công việc | Có | Không | Có |

Email được gửi khi công chức có địa chỉ email trong hồ sơ. Tin Telegram được gửi vào nhóm cấu hình của lõi, nên chỉ ghi số công việc hoặc số đề xuất, ví dụ "Công việc số 123 mới được giao, hạn 05/12/2026". Tin không có tên người, tên công việc, điểm hay nhận xét. Chi tiết nằm trong ứng dụng và trong email.

Hẹn giờ chạy trễ quá 1 giờ so với giờ hẹn, hoặc có giờ hẹn trước lúc quy trình bắt đầu, chỉ tạo thông báo trong ứng dụng. Nhờ đó, Operaton chạy lại sau thời gian dừng hay lệnh tạo dữ liệu mẫu không gửi hàng loạt tin Telegram.

Sau mỗi thay đổi, ứng dụng gửi tin tức thời tới công chức và người duyệt. Danh sách công việc và trang chi tiết đang mở tự tải lại.
