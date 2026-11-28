<!-- SPDX-License-Identifier: Apache-2.0 -->
# Đóng góp cho SaigonOS KPI

Cảm ơn bạn đã quan tâm đến SaigonOS KPI. Mọi đóng góp được tiếp nhận qua issue và pull request trên GitHub.

## Báo lỗi và đề xuất

Để báo lỗi hoặc đề xuất tính năng, mở một [issue](https://github.com/tynnpdhsp/SaigonOS-KPI/issues/new/choose) và chọn mẫu phù hợp. Lỗ hổng bảo mật không báo qua issue mà làm theo hướng dẫn trong [SECURITY.md](SECURITY.md).

## Chuẩn bị môi trường

Cần Node.js 24 trở lên, Git, Docker và môi trường conda `saigonos` đã cài SaigonOS theo trang [Cài đặt](https://github.com/tynnpdhsp/SaigonOS/blob/main/docs/install.md).

```bash
git clone https://github.com/tynnpdhsp/SaigonOS-KPI.git
cd SaigonOS-KPI
npm ci
pip install reuse==6.3.0
```

## Kiểm tra trước khi commit

```bash
reuse lint
npm run typecheck
npm run dependencies -- --check
npm test
saigonos apply --check .
```

- `reuse lint` kiểm tra thông tin giấy phép của mọi file.
- `npm run typecheck` kiểm tra kiểu của mã TypeScript.
- `npm run dependencies -- --check` đối chiếu [DEPENDENCIES.md](DEPENDENCIES.md) với lock file. Khi thêm thư viện hoặc đổi phiên bản, chạy `npm run dependencies` để tạo lại file này.
- `npm test` chạy unit test.
- `saigonos apply --check .` kiểm tra bản khai báo và các thư mục của ứng dụng. Lệnh cần thư mục làm việc đã tạo bằng `saigonos init`, nhưng không cần hệ thống đang chạy.

## Quy ước

- Mỗi file mới bắt đầu bằng một dòng `SPDX-License-Identifier` với giá trị `Apache-2.0`, viết dưới dạng comment theo cú pháp của loại file đó.
- Tính năng mới có kiểm thử đi kèm.
- Mỗi commit message chỉ gồm một dòng theo quy ước [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), ví dụ `feat: thêm bảng danh mục sản phẩm`.
- Mỗi thay đổi được thực hiện trên một branch riêng, rồi mở pull request vào `main`. Pull request chỉ được merge khi CI chạy thành công.
- Thay đổi ảnh hưởng đến người dùng được ghi vào mục "Chưa phát hành" của [CHANGELOG.md](CHANGELOG.md).
- Chỉ dùng thư viện có giấy phép nguồn mở được OSI công nhận, theo các quy tắc ở cuối [DEPENDENCIES.md](DEPENDENCIES.md).

## Giấy phép của phần đóng góp

Mọi đóng góp được phát hành theo giấy phép Apache-2.0, giống như phần còn lại của dự án.
