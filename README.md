<!-- SPDX-License-Identifier: Apache-2.0 -->
# SaigonOS KPI

SaigonOS KPI là ứng dụng theo dõi, đánh giá kết quả thực hiện nhiệm vụ của công chức hằng tháng theo Nghị định 335/2025/NĐ-CP. Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS) và được cài đặt bằng lệnh `saigonos apply`.

Ứng dụng đang được xây dựng và chưa có phiên bản phát hành. Các thay đổi được ghi trong [CHANGELOG.md](CHANGELOG.md). Các văn bản mà ứng dụng làm theo và cách hiểu những chỗ văn bản chưa rõ được trình bày ở trang [Căn cứ pháp lý](docs/legal-basis.md). Các việc dự kiến làm sau được ghi trong [ROADMAP.md](ROADMAP.md).

## Yêu cầu

- SaigonOS 1.2.0 trở lên đang chạy, cài đặt theo trang [Cài đặt](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/install.md) của SaigonOS.
- Node.js 24 trở lên, chỉ cần khi phát triển ứng dụng.

## Cài đặt

Các lệnh sau chạy trong môi trường conda `saigonos`:

```bash
git clone https://github.com/tynnpdhsp/SaigonOS-KPI.git
cd SaigonOS-KPI
saigonos apply .
```

## Đóng góp

Cách báo lỗi, đề xuất tính năng và gửi pull request được trình bày trong [CONTRIBUTING.md](CONTRIBUTING.md). Lỗ hổng bảo mật được báo cáo riêng theo [SECURITY.md](SECURITY.md).

## Giấy phép

Ứng dụng dùng giấy phép Apache-2.0. Toàn văn giấy phép nằm trong file [LICENSE](LICENSE). Các thư viện và công cụ cùng giấy phép của chúng được liệt kê trong [DEPENDENCIES.md](DEPENDENCIES.md).
