<!-- SPDX-License-Identifier: Apache-2.0 -->
# Kiến nghị

Trang này trình bày cách gửi và giải quyết kiến nghị về kết quả đánh giá, xếp loại theo Điều 22 Nghị định 335/2025/NĐ-CP trên giao diện tại `/apps/kpi/`. Các cách hiểu văn bản được ghi ở trang [Căn cứ pháp lý](legal-basis.md).

## Công chức

- Trang Kiến nghị của tôi liệt kê các kiến nghị đã gửi. Công chức kiến nghị được về kết quả của tháng đã tổng hợp và khóa, và về xếp loại chất lượng năm đã có quyết định. Phiếu tháng đã khóa và trang Xếp loại năm của tôi có đường dẫn tới hộp gửi kiến nghị.
- Mỗi kết quả chỉ có một kiến nghị đang chờ giải quyết. Hộp gửi kiến nghị ghi rõ người giải quyết và hạn giải quyết.
- Ngày nhận lấy theo giờ máy chủ lúc kiến nghị được gửi. Hạn giải quyết là 07 ngày làm việc kể từ ngày nhận, không tính thứ Bảy, Chủ nhật và ngày nghỉ trong bảng cấu hình.
- Khi kiến nghị được giải quyết, công chức nhận thông báo kèm nội dung trả lời.

## Người giải quyết

Theo Điều 22, người có thẩm quyền đánh giá, xếp loại giải quyết kiến nghị. Kiến nghị về kết quả tháng do người đánh giá của công chức giải quyết. Kiến nghị về xếp loại năm do người xếp loại giải quyết, như ở trang [Xếp loại chất lượng năm](annual-rating.md#người-quyết-định).

- Trang Giải quyết kiến nghị liệt kê kiến nghị chờ mình giải quyết, kiến nghị quá hạn đứng đầu.
- Người giải quyết chấp nhận hoặc không chấp nhận. Nội dung trả lời dài ít nhất 50 ký tự.
- Chấp nhận kiến nghị về kết quả tháng thì người giải quyết ghi điểm tiêu chí chung và điểm tiêu chí kết quả mới. Ứng dụng tính tổng điểm và mức theo cấu hình của tháng đó.
- Chấp nhận kiến nghị về xếp loại năm thì người giải quyết ghi mức mới, số và ngày ký của quyết định thay thế. Mức mới phải đúng mức theo điểm như quyết định đầu tiên.
- Ngay sau khi ghi, trình duyệt của người giải quyết in phiếu Mẫu số 01 hoặc Mẫu số 02 theo kết quả mới.

## Các phiên bản kết quả

- Kết quả cũ được giữ nguyên. Kiến nghị được chấp nhận tạo thêm một phiên bản mới kèm lý do, người quyết định và thời điểm quyết định.
- Bảng điểm, tổng hợp quý, 6 tháng, năm, bảng điều khiển và xếp loại năm dùng phiên bản mới nhất. Trang chi tiết của kiến nghị có bảng các phiên bản, mỗi phiên bản có phiếu PDF tải về được.
- Hồ dữ liệu nhận phiên bản mới qua view `revision_snapshot`, theo thời điểm quyết định. File của các tháng đã chốt trước đó không đổi.

## Quy tắc

- Chỉ người giải quyết ghi được kết quả giải quyết, bằng hàm `decide_appeal`. Kết quả của tháng đã khóa không sửa được bằng đường nào khác.
- Kiến nghị đã giải quyết không giải quyết lại được.
- Quy trình `kpi.appeal` hẹn giờ tới 8 giờ ngày sau hạn. Kiến nghị còn mở lúc đó thì người giải quyết và người đánh giá của họ nhận thông báo quá hạn.

## Thông báo

| Sự kiện | Người nhận | Trong ứng dụng | Telegram | Email |
|---|---|---|---|---|
| Công chức gửi kiến nghị | Người giải quyết | Có | Có | Có |
| Kiến nghị quá hạn | Người giải quyết và người đánh giá của họ | Có | Có | Có |
| Kiến nghị được giải quyết | Công chức | Có | Không | Có |

Tin Telegram chỉ ghi số kiến nghị và hạn, ví dụ "Kiến nghị số 7 chờ giải quyết, hạn 14/12/2026". Tin không có tên người hay nội dung kiến nghị.
