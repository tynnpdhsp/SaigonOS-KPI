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
npm run build
npm run deps -- --check
npm test
saigonos apply --check .
```

- `reuse lint` kiểm tra thông tin giấy phép của mọi file.
- `npm run typecheck` kiểm tra kiểu của mã TypeScript, gồm cả mã của giao diện.
- `npm run build` build giao diện từ thư mục `web` ra thư mục `ui`. Thư mục `ui` không được commit. Lệnh `saigonos apply` cần thư mục này. File release chỉ chứa mã nguồn, nên cũng phải chạy lệnh này trước khi cài đặt.
- `npm run deps -- --check` đối chiếu [DEPENDENCIES.md](DEPENDENCIES.md) với lock file. Khi thêm thư viện hoặc đổi phiên bản, chạy `npm run deps` để tạo lại file này.
- `npm test` chạy unit test. Unit test của các file SQL cần một PostgreSQL 18 trống, nghe ở cổng 55432 với mật khẩu `postgres`, ví dụ container chạy bằng lệnh `docker run -d --rm --name kpi-test-db -e POSTGRES_PASSWORD=postgres -p 127.0.0.1:55432:5432 postgres:18.6-alpine`. Biến môi trường `KPI_TEST_DATABASE_URL` dùng để trỏ tới máy chủ khác. Mỗi file test tạo một database riêng rồi xóa khi chạy xong.
- `npm run test:integration` chạy integration test trên một SaigonOS thật đã cài đặt ứng dụng bằng `saigonos apply .`. Biến môi trường `SAIGONOS_HOME` trỏ tới thư mục làm việc, mặc định là `~/saigonos`. Test chạy lệnh `npm run sample-data` với ngày 10/12/2026, đăng nhập bằng các tài khoản vừa tạo qua PKCE rồi gọi API của ứng dụng. Do đó, test cần ứng dụng vừa cài đặt, chưa có dữ liệu. Để chạy lại, gỡ hẳn ứng dụng bằng `saigonos remove kpi --purge --yes` rồi cài đặt lại. CI chạy các test này ở mỗi pull request.
- `saigonos apply --check .` kiểm tra bản khai báo và các thư mục của ứng dụng. Lệnh cần thư mục làm việc đã tạo bằng `saigonos init`, nhưng không cần hệ thống đang chạy.

## Cấu trúc của giao diện

Mã nguồn giao diện nằm trong thư mục `web`. File `web/index.html` là trang gốc, thư mục `web/public` chứa file tĩnh như logo. Thư mục `web/src` chia theo vai trò:

| Thư mục | Nội dung |
|---|---|
| `app` | Thành phần gốc, danh sách trang và dữ liệu dùng chung như danh bạ, kỳ đánh giá |
| `layout` | Menu trái, thanh trên, chuông thông báo, hộp báo hết phiên |
| `pages` | Mỗi trang một file |
| `components` | Thành phần dùng lại ở nhiều trang, ví dụ tiêu đề trang, ô số liệu, cột của bảng |
| `hooks` | React hook dùng lại |
| `services` | Đăng nhập bằng Keycloak, gọi API, kết nối Centrifugo |
| `model` | Kiểu dữ liệu và nhãn trạng thái |
| `utils` | Hàm định dạng ngày giờ, số |
| `styles` | Theme của Ant Design và CSS chung |

Trang mới được thêm vào `app/routes.tsx`. Menu trái lấy tên, biểu tượng và nhóm của trang từ file này.

## Quy ước

- Mỗi file mới bắt đầu bằng một dòng `SPDX-License-Identifier` với giá trị `Apache-2.0`, viết dưới dạng comment theo cú pháp của loại file đó.
- Tính năng mới có kiểm thử đi kèm.
- Mỗi commit message chỉ gồm một dòng theo quy ước [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), ví dụ `feat: thêm bảng danh mục sản phẩm`.
- Mỗi thay đổi được thực hiện trên một branch riêng, rồi mở pull request vào `main`. Pull request chỉ được merge khi CI chạy thành công.
- Thay đổi ảnh hưởng đến người dùng được ghi vào mục "Chưa phát hành" của [CHANGELOG.md](CHANGELOG.md).
- Chỉ dùng thư viện có giấy phép nguồn mở được OSI công nhận, theo các quy tắc ở cuối [DEPENDENCIES.md](DEPENDENCIES.md).

## Giấy phép của phần đóng góp

Mọi đóng góp được phát hành theo giấy phép Apache-2.0, giống như phần còn lại của dự án.
