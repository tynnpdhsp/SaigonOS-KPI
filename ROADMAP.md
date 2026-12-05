<!-- SPDX-License-Identifier: Apache-2.0 -->
# Lộ trình

File này ghi các việc chưa có trong phiên bản hiện tại và dự kiến làm sau.

- Đánh giá người lao động làm công tác hỗ trợ, phục vụ như lái xe, bảo vệ, lễ tân, theo Chương III của sổ tay hướng dẫn của Bộ Nội vụ. Kết quả là trung bình của ba tiêu chí chất lượng, tuân thủ quy trình và hiệu quả công việc, do người quản lý chấm theo tỷ lệ phần trăm.
- Đồng bộ thật kết quả tháng, quý và xếp loại năm lên Cơ sở dữ liệu quốc gia về cán bộ, công chức, viên chức. Hiện ứng dụng chỉ chuẩn bị dữ liệu, như ở mục [Phần chỉ mô phỏng](docs/legal-basis.md#phần-chỉ-mô-phỏng).
- Kết nối với phần mềm quản lý văn bản và giao nhiệm vụ để lấy việc được giao và sản phẩm.
- Ký số chuyên dùng công vụ cho phiếu tháng và phiếu xếp loại năm.
- Đánh giá, xếp loại tổ chức theo Chương II Nghị định 335/2025/NĐ-CP.
- Đánh giá viên chức và đơn vị sự nghiệp công lập theo Nghị định 233/2026/NĐ-CP trong cùng ứng dụng với công chức. Mỗi đơn vị sự nghiệp dùng công thức tính điểm và tiêu chí chung theo quy chế đánh giá của đơn vị.
- Quyết định xếp loại chất lượng mới thay thế quyết định đã ban hành khi phát hiện kết quả không chính xác, theo khoản 3 Điều 21 Nghị định 335/2025/NĐ-CP.
- Agent gợi ý sản phẩm gần nhất trong danh mục và hệ số tạm khi giao công việc ngoài danh mục.
- Agent đọc file sản phẩm nộp lên và liệt kê chỗ còn thiếu so với yêu cầu của công việc.
- Agent soạn nháp phần ưu điểm, hạn chế của phiếu tháng để công chức sửa rồi gửi.
- Cung cấp các công cụ chỉ đọc của trợ lý qua Model Context Protocol (MCP) để agent khác dùng lại với quyền của người dùng.
- Dùng máy chủ AI chạy trong mạng nội bộ có API kiểu OpenAI, ví dụ Ollama, cho cơ quan không gửi dữ liệu ra ngoài. Việc này cần nhận tên model không có tên nhà phát triển và khai dải mạng ở biến `SAIGONOS_SERVICE_NETWORKS` của SaigonOS.
