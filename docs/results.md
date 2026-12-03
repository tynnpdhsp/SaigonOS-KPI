<!-- SPDX-License-Identifier: Apache-2.0 -->
# Tổng hợp kết quả và bảng điều khiển

Trang này trình bày việc tổng hợp và khóa kết quả tháng, theo dõi tiến độ, bảng điều khiển và tổng hợp kết quả theo quý, 6 tháng, năm trên giao diện tại `/apps/kpi/`. Các cách hiểu văn bản được ghi ở trang [Căn cứ pháp lý](legal-basis.md).

## Tổng hợp và khóa kết quả tháng

Trang Tổng hợp và khóa kết quả tháng dành cho người có role `kpi.to-chuc-can-bo`. Nút Tổng hợp và khóa kết quả tháng chỉ chạy khi kỳ đã kết thúc và không còn việc nào dưới đây. Trang liệt kê từng việc còn thiếu để người phụ trách xử lý:

- Công việc chưa gửi cho công chức, đang chờ duyệt hoặc đang chờ xử lý vì người được giao báo không làm được.
- Đề xuất công việc phát sinh chờ duyệt.
- Công chức chưa được giao công việc nào theo kế hoạch.
- Phiếu tháng chưa lập, chưa gửi hoặc chưa được xác nhận.

Khi khóa, ứng dụng lưu điểm của từng công chức, mức tương ứng với điểm và phiên bản cấu hình đang dùng, rồi báo tổng điểm cho từng công chức trong ứng dụng. Mức tương ứng với điểm không phải kết quả xếp loại, theo cách hiểu 19.

## Phiếu PDF

- Ngay sau khi khóa, trình duyệt của người khóa in phiếu Mẫu số 01 của từng công chức, tải lên kho file của SaigonOS và chia sẻ cho chính công chức, người đánh giá, role `kpi.to-chuc-can-bo` và `kpi.lanh-dao`. Trang ghi số phiếu đã in. Khi việc in bị dừng giữa chừng, trang báo số phiếu còn thiếu và có nút in tiếp.
- Mỗi phiên bản kết quả có một phiếu. Phiếu đã in thì không in lại. Kiến nghị được chấp nhận tạo phiên bản mới, người giải quyết in phiếu mới, phiếu cũ vẫn được giữ.
- Mã băm SHA-256 của file do lõi tính được lưu cùng phiếu và ghi vào audit log.
- Phiếu tháng đã khóa có nút tải phiếu Mẫu số 01. Công chức chỉ tải được phiếu của mình.

Kỳ đã khóa thì không thêm, sửa hay xóa được dữ liệu của kỳ và không mở lại được. Khóa lần hai chỉ báo thời điểm đã khóa, dữ liệu không đổi. Cấu hình mới chỉ áp dụng cho các kỳ chưa khóa.

## Hồ dữ liệu

Bản khai báo của ứng dụng khai view `period_snapshot` trong mục `snapshots`. Mỗi dòng của view là kết quả của một công chức trong một kỳ, kèm cột `tasks` liệt kê các công việc, lần báo xong được duyệt và file của lần đó. Lõi SaigonOS chốt số liệu của từng tháng đã hết vào hồ dữ liệu, như ở trang [Lưu trữ và chốt số liệu](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/apps/archive.md) của lõi.

Luật `not_null` trên cột `closed_at` giữ tháng chưa khóa ở ngoài hồ dữ liệu. Khi một tháng đã hết mà kết quả chưa được khóa, lõi báo cho quản trị một lần. Sau khi tổ chức cán bộ khóa kết quả, lần chạy kế tiếp của lõi đưa tháng đó vào hồ dữ liệu.

## Theo dõi tiến độ

Trang Theo dõi tiến độ dành cho trưởng phòng với phòng mình, tổ chức cán bộ và lãnh đạo với cả cơ quan. Trang chỉ có ở kỳ chưa khóa. Mỗi công chức có số công việc đang làm, có hạn trong 3 ngày tới, đã quá hạn mà chưa xong, đang chờ duyệt và điểm dự báo.

- Điểm dự báo được tính như kỳ kết thúc hôm nay. Ứng dụng chỉ xét công việc đã có kết quả và công việc đã quá hạn mà chưa xong, bỏ qua công việc đang chờ duyệt. Tiêu chí chung lấy điểm của phiếu khi phiếu đã chấm đủ 10 mục, nếu chưa thì lấy 30 điểm. Điểm d, đ, e của người đứng đầu và cấp phó lấy 100%, trừ điểm đ, e đã chấm.
- Người có điểm dự báo dưới 50 được đánh dấu là có nguy cơ. Ứng dụng báo trong ứng dụng cho người đó và người đánh giá, mỗi kỳ một lần. Việc kiểm tra chạy khi quy trình báo công việc quá hạn và sau mỗi lần công việc của kỳ thay đổi.

## Bảng điều khiển

Trang Bảng điều khiển dành cho tổ chức cán bộ và lãnh đạo. Người khác gọi các hàm của bảng điều khiển qua API thì nhận mã 403.

- Bảng lọc được theo kỳ, đơn vị và vị trí việc làm. Kỳ đã khóa lấy điểm đã lưu, kỳ chưa khóa hiện điểm tạm tính.
- Bảng có số công chức, điểm trung bình, tỷ lệ công việc trễ hạn, số người dưới 50 điểm, số người ở từng mức và điểm trung bình của từng phòng theo tháng. Bấm vào một người để xem bảng điểm từng công việc.
- Công việc trễ hạn là công việc đã duyệt hoặc đang chờ duyệt mà ngày báo xong sau hạn, hoặc công việc chưa báo xong mà hạn đã qua. Công việc chưa gửi và công việc đã chuyển cho người khác không được tính. Công việc được xác nhận lý do khách quan vẫn được tính là trễ hạn, chỉ không bị trừ điểm.
- Bảng tự cập nhật. Sau mỗi thay đổi của công việc, phiếu hay điểm đ, e, ứng dụng gửi tin tức thời tới kênh `role:kpi.to-chuc-can-bo` và `role:kpi.lanh-dao`.

## Tổng hợp kết quả

Trang Tổng hợp kết quả dành cho trưởng phòng với phòng mình, tổ chức cán bộ và lãnh đạo với cả cơ quan. Công chức xem kết quả của mình ở trang Điểm của tôi.

- Theo khoản 3 Điều 17, điểm quý là trung bình 3 tháng của quý. Điểm 6 tháng đầu năm, 6 tháng cuối năm và cả năm là trung bình các tháng tương ứng, theo cách hiểu 21.
- Chỉ các kỳ đã tổng hợp và khóa được tính. Mỗi điểm trung bình ghi kèm số tháng đã có. Tháng vắng có lý do không có điểm nên không được tính.
- Mức theo điểm cả năm chưa phải quyết định xếp loại năm.
