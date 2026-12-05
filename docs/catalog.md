<!-- SPDX-License-Identifier: Apache-2.0 -->
# Danh mục sản phẩm

Trang này trình bày cách lập và phê duyệt danh mục sản phẩm, công việc và hệ số quy đổi theo khoản 2 Điều 13 Nghị định 335/2025/NĐ-CP và mục III.2 Chương II của sổ tay hướng dẫn của Bộ Nội vụ. Giao diện ở trang Danh mục sản phẩm tại `/apps/kpi/`.

## Trình tự

1. Tổ chức cán bộ lập danh mục nháp cho một năm.
2. Tổ chức cán bộ sửa danh mục hoặc nhập từ file Excel, chọn một sản phẩm chuẩn rồi trình phê duyệt.
3. Người đứng đầu cơ quan quản lý phê duyệt, hoặc trả lại kèm lý do dài ít nhất 50 ký tự. Danh mục bị trả lại trở về bản nháp để sửa và trình lại.

Danh mục đã được phê duyệt không sửa được. Mỗi năm có tối đa một danh mục chờ phê duyệt và một danh mục đã được phê duyệt. Công việc của năm chỉ được giao theo danh mục đã được phê duyệt.

## Nội dung

- Mỗi danh mục có tối đa 5 nhóm theo độ phức tạp. Mỗi nhóm có khung điểm tối đa.
- Mỗi sản phẩm có nhiệm vụ, công việc chi tiết, sản phẩm đầu ra, nhóm và điểm chấm không vượt khung điểm của nhóm.
- Hệ số quy đổi bằng điểm chấm chia điểm của sản phẩm chuẩn, làm tròn 1 chữ số thập phân. Hệ số do ứng dụng tính, không nhập tay. Hệ số nhỏ hơn 0,1 thì không trình được.

## Nhập từ file Excel

- Trang của danh mục nháp có nút tải file mẫu và nút nhập file. File mẫu có 9 cột theo Phụ lục III của sổ tay: Stt, Nhiệm vụ, Công việc chi tiết, Sản phẩm đầu ra, Phân nhóm, Khung điểm tối đa, Điểm chấm, Hệ số quy đổi, Ghi chú.
- Sản phẩm chuẩn là dòng có chữ "chuẩn" ở cột Ghi chú. Cột Hệ số quy đổi được bỏ qua vì ứng dụng tự tính.
- Trình duyệt đọc file và báo lỗi theo từng dòng của file. File không còn lỗi thì toàn bộ nhóm và sản phẩm của bản nháp được thay bằng nội dung của file.

Trang của danh mục nháp cũng có nút "Lập nháp bằng agent". Agent lập bản nháp từ sổ đăng ký văn bản đi, như ở trang [Trợ lý AI](agent.md#lập-danh-mục-nháp-bằng-agent).

## Thông báo

| Sự kiện | Người nhận | Trong ứng dụng | Telegram | Email |
|---|---|---|---|---|
| Tổ chức cán bộ trình danh mục | Người đứng đầu cơ quan quản lý | Có | Có | Có |
| Danh mục bị trả lại | Người trình | Có | Có | Có |
| Danh mục được phê duyệt | Người trình | Có | Không | Có |
