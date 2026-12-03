<!-- SPDX-License-Identifier: Apache-2.0 -->
# Phiếu tháng

Trang này trình bày cách lập, gửi và xác nhận phiếu theo dõi, đánh giá hằng tháng trên giao diện tại `/apps/kpi/`. Phiếu theo Mẫu số 01 Phụ lục II và khoản 2 Điều 17 Nghị định 335/2025/NĐ-CP, như ở trang [Căn cứ pháp lý](legal-basis.md).

## Công chức

- Trang Phiếu của tôi hiện phiếu của từng kỳ. Công chức tự chấm 10 mục tiêu chí chung ở phần I, ghi ưu điểm (mục II.4) và hạn chế, khuyết điểm (mục II.5). Điểm tiêu chí chung, điểm kết quả thực hiện nhiệm vụ và tổng điểm ở mục II.1 đến II.3 do ứng dụng tính.
- Bản nháp được lưu ở mọi lúc trong kỳ. Phiếu chỉ gửi được từ ngày cuối của kỳ, khi đã chấm đủ 10 mục và ghi cả ưu điểm lẫn hạn chế, khuyết điểm.
- Phiếu đã gửi thì không sửa được. Khi người đánh giá trả lại, công chức sửa rồi gửi lại. Khi công chức sửa điểm tự chấm của một mục, điểm xác nhận và lý do mà người đánh giá đã ghi cho mục đó bị bỏ, người đánh giá xác nhận lại mục này.
- Khi tổ chức cán bộ tổng hợp và khóa kết quả tháng, công chức nhận thông báo kèm tổng điểm của mình.

## Người đánh giá

Người đánh giá được xác định như ở trang [Giao việc, nộp và duyệt sản phẩm](assignments.md#xác-định-người-đánh-giá). Trang Phiếu cần xác nhận liệt kê phiếu của những người mình đánh giá, lọc theo kỳ và trạng thái.

- Người đánh giá ghi ý kiến nhận xét ở mục II.6. Để sửa điểm tự chấm của một mục, người đánh giá ghi lý do dài ít nhất 50 ký tự.
- Với người đứng đầu và cấp phó, người đánh giá chấm thêm điểm đ về tổ chức, điều hành và điểm e về đoàn kết, ở mức 100% hoặc 50%. Chấm 50% phải ghi lý do. Điểm d do ứng dụng tính.
- Người đánh giá trả lại phiếu để công chức sửa, hoặc xác nhận phiếu. Phiếu chỉ được xác nhận sau ngày cuối của kỳ, khi người đó không còn công việc chưa gửi, chờ duyệt, chờ xử lý hay đề xuất chờ duyệt. Phiếu của người đứng đầu và cấp phó còn cần điểm đ, e và phiếu đã xác nhận của mọi người trong phạm vi tính điểm d, trừ người vắng cả kỳ.
- Sau khi phiếu được xác nhận, công việc, đề xuất và điểm đ, e của người đó trong kỳ không thay đổi được nữa. Công việc chưa báo xong được tính là chưa hoàn thành.

## Quy tắc

- Lúc gửi và lúc xác nhận lấy theo giờ máy chủ. Thời điểm do trình duyệt gửi lên bị bỏ qua.
- Điểm tự chấm và điểm xác nhận không vượt điểm tối đa của mục.
- Công chức không tự nhận xét hay xác nhận phiếu của mình. Người đánh giá không lập hay sửa phần tự đánh giá.
- Phiếu đã xác nhận không sửa được. Kỳ đã tổng hợp và khóa kết quả thì không thêm, sửa hay xóa được phiếu và điểm.

## Thông báo

| Sự kiện | Người nhận | Trong ứng dụng | Telegram | Email |
|---|---|---|---|---|
| Công chức gửi phiếu | Người đánh giá | Có | Có | Có |
| Người đánh giá trả lại phiếu | Công chức | Có | Có | Có |
| Người đánh giá xác nhận phiếu | Công chức | Có | Không | Có |

Tin Telegram chỉ ghi kỳ của phiếu, ví dụ "Có phiếu tháng 11/2026 chờ xác nhận". Tin không có tên người, điểm hay nhận xét.
