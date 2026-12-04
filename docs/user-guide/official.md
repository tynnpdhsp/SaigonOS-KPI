<!-- SPDX-License-Identifier: Apache-2.0 -->
# Hướng dẫn cho công chức

Trang này dành cho người có role `kpi.cong-chuc`. Đăng nhập, menu, thông báo và các lỗi chung được trình bày ở trang [Hướng dẫn sử dụng](README.md).

## Mục đích và hạn xử lý

Công chức báo kết quả từng công việc được giao và nộp file sản phẩm trên ứng dụng. Ứng dụng tính điểm tháng từ các kết quả này theo Nghị định 335/2025/NĐ-CP. Cuối kỳ, công chức tự chấm tiêu chí chung trên phiếu tháng và gửi cho người đánh giá.

| Việc cần làm | Thời hạn | Ghi chú |
|---|---|---|
| Báo xong công việc | Trước hạn hoàn thành ghi trên công việc | Mỗi ngày chậm bị trừ 25% điểm tiến độ của công việc đó, trừ khi người đánh giá xác nhận nguyên nhân khách quan. Ứng dụng nhắc lúc 8 giờ ngày trước hạn và báo quá hạn lúc 8 giờ ngày sau hạn |
| Báo không làm được | Ngay khi biết không hoàn thành được | Công việc vẫn tính vào tổng số công việc được giao nhưng không tính là hoàn thành |
| Ghi nhật ký công việc | Trong ngày làm việc | Chỉ ghi được cho ngày hôm nay |
| Gửi phiếu tháng | Từ ngày cuối của kỳ. Kỳ tháng 12 kết thúc ngày 15/12 | Kết quả tháng chưa khóa được khi còn phiếu chưa gửi |
| Lập phiếu xếp loại năm | Trước khi tổ chức cán bộ đề xuất mức xếp loại | Xếp loại năm được thực hiện trước ngày 15/12 (khoản 2 Điều 19) |
| Gửi kiến nghị | Sau khi kết quả tháng được khóa hoặc năm có quyết định xếp loại | Người giải quyết trả lời trong 07 ngày làm việc (Điều 22) |

## Xem công việc được giao

![Trang Công việc của tôi](images/official-tasks.png)

1. Bấm Công việc của tôi ở menu bên trái.
2. Chọn kỳ. Mặc định là tháng đang làm.
3. Lọc theo trạng thái: đang làm, làm lại, quá hạn, chờ duyệt hay đã duyệt.
4. Bấm vào một công việc để mở trang chi tiết.
5. Bấm Đăng ký công việc phát sinh khi làm một công việc phát sinh chưa được giao.

## Báo xong và ghi nhật ký công việc

![Trang chi tiết công việc](images/official-task.png)

1. Nhập số lượng đã hoàn thành. Số lượng không vượt số lượng được giao.
2. Bấm Chọn file rồi chọn file sản phẩm. Mỗi file được tải lên và quét mã độc ngay. File hiện dòng Không có mã độc là nộp được.
3. Ghi chú cho người duyệt nếu cần.
4. Bấm Báo xong. Công việc chuyển sang chờ duyệt và người duyệt nhận thông báo. File sản phẩm được tự chia sẻ cho người duyệt.
5. Khi không làm được, bấm Báo không làm được và ghi lý do. Người duyệt sẽ chuyển công việc cho người khác hoặc giữ bạn làm tiếp.
6. Ghi nội dung đã làm trong ngày ở khung Nhật ký công việc.
7. Nhập số giờ đã làm.
8. Bấm Ghi nhật ký. Nhật ký chỉ xóa được trong ngày ghi và không tính vào điểm.

Khi người duyệt yêu cầu làm lại, công việc chuyển sang trạng thái Làm lại. Lý do làm lại nằm ở khung Lịch sử xử lý. Sửa sản phẩm rồi báo xong lại như các bước trên.

## Đăng ký công việc phát sinh

![Hộp đăng ký công việc phát sinh](images/official-request.png)

1. Chọn căn cứ: sản phẩm trong danh mục hoặc ngoài danh mục.
2. Chọn sản phẩm trong danh mục. Với công việc ngoài danh mục, ghi sản phẩm đầu ra và hệ số đề nghị.
3. Ghi tên công việc.
4. Nhập số lượng.
5. Chọn hạn hoàn thành trong kỳ.
6. Ghi lý do phát sinh.
7. Bấm Gửi đề xuất. Công việc chỉ được tính điểm sau khi người đánh giá chấp nhận.

## Tự chấm và gửi phiếu tháng

![Phần tự chấm của phiếu tháng](images/official-form.png)

1. Bấm Phiếu của tôi ở menu bên trái rồi chọn kỳ.
2. Nhập điểm cho từng mục ở cột Điểm do cá nhân tự chấm. Điểm không vượt điểm tối đa của mục. Điểm tiêu chí kết quả và tổng điểm do ứng dụng tính.

![Phần gửi phiếu tháng](images/official-form-send.png)

1. Ghi ưu điểm.
2. Ghi hạn chế, khuyết điểm.
3. Bấm Lưu bản nháp. Bản nháp lưu được ở mọi lúc trong kỳ.
4. Bấm Gửi phiếu. Nút này chỉ bấm được từ ngày cuối của kỳ. Phiếu đã gửi thì không sửa được, trừ khi người đánh giá trả lại.

## Xem điểm

Trang Điểm của tôi có tổng điểm từng kỳ, bảng điểm từng công việc theo các cột của Bảng 1 đến Bảng 3 trong sổ tay của Bộ Nội vụ và điểm trung bình theo quý, 6 tháng và cả năm. Tháng chưa khóa hiện điểm tạm tính.

## Tải phiếu và gửi kiến nghị

![Phiếu của tháng đã khóa](images/official-closed-form.png)

1. Khi kết quả tháng đã được tổng hợp và khóa, bấm Tải phiếu Mẫu 01 để tải phiếu PDF của mình.
2. Nếu chưa đồng ý với kết quả, bấm gửi kiến nghị.

![Hộp gửi kiến nghị](images/official-appeal.png)

1. Chọn kết quả muốn kiến nghị. Dưới ô này ghi người giải quyết và hạn giải quyết.
2. Ghi nội dung kiến nghị, nêu kết quả chưa đúng ở đâu và căn cứ.
3. Bấm Gửi kiến nghị. Trang Kiến nghị của tôi liệt kê các kiến nghị đã gửi và kết quả giải quyết.

## Lập phiếu xếp loại năm

![Phiếu xếp loại chất lượng năm](images/official-annual.png)

1. Bấm Xếp loại năm của tôi ở menu bên trái. Ở mục II, chọn mức tự xếp loại. Mục I ghi điểm trung bình các tháng và mức tương ứng với điểm.
2. Bấm Lập phiếu. Phiếu sửa được tới khi tổ chức cán bộ đề xuất mức xếp loại.

Khi đã có quyết định, trang hiện mức, số và ngày ký của quyết định, kèm phiếu Mẫu số 02 để tải về. Trang cũng có danh sách kết quả xếp loại được công khai trong cơ quan.

## Xử lý lỗi thường gặp

| Thông báo hoặc hiện tượng | Cách xử lý |
|---|---|
| Hãy chọn ít nhất một file sản phẩm. | Công việc này bắt buộc nộp file. Bấm Chọn file, chọn file sản phẩm rồi bấm Báo xong |
| Có mã độc nên không nộp được, ghi bên cạnh tên file | Bấm dấu X bên cạnh file để bỏ file đó. Kiểm tra lại máy tính rồi chọn file sạch |
| Hãy bỏ file có lỗi hoặc có mã độc trước khi báo xong. | Bỏ các file có dấu cảnh báo đỏ rồi bấm Báo xong |
| Nút Báo xong mờ, chưa bấm được | File đang được tải lên và quét mã độc. Chờ tới khi mọi file hiện Không có mã độc |
| Phiếu gửi được từ ngày 15/12/2026, ngày cuối của kỳ. Trước ngày này chỉ lưu được bản nháp. | Bấm Lưu bản nháp. Gửi phiếu từ ngày cuối của kỳ |
| Còn 2 mục tiêu chí chung chưa tự chấm | Chấm đủ 10 mục ở cột Điểm do cá nhân tự chấm |
| Phiếu phải ghi ưu điểm và hạn chế, khuyết điểm trước khi gửi | Ghi cả mục 4 và mục 5 rồi gửi lại |
| Ngày 04/12/2026 đã ghi 20 giờ, ghi thêm 5,5 giờ sẽ vượt 24 giờ | Tổng số giờ ghi trong một ngày không quá 24. Sửa lại số giờ |
| Hãy chọn mức tự xếp loại | Chọn một mức ở mục II rồi bấm Lập phiếu |
| Năm 2026 bạn mới có 5 tháng có kết quả, chưa đủ 06 tháng nên không xếp loại chất lượng (khoản 1 Điều 11). | Đây không phải lỗi. Người có dưới 06 tháng có kết quả trong năm thì không được xếp loại |
