<!-- SPDX-License-Identifier: Apache-2.0 -->
# Thư viện và gói phụ thuộc

File này liệt kê các thư viện và công cụ mà ứng dụng sử dụng. Mỗi dòng ghi phiên bản, giấy phép, mô tả và nguồn. File do lệnh `npm run deps` tạo ra từ `package.json` và `package-lock.json`. Không sửa trực tiếp file này.

Ứng dụng chạy trên [SaigonOS](https://github.com/tynnpdhsp/SaigonOS), một dự án dùng giấy phép Apache-2.0. Ứng dụng không đóng gói phần mềm nào của SaigonOS.

## Thư viện đi kèm ứng dụng

Ứng dụng chưa dùng thư viện nào.

## Công cụ phát triển

Các công cụ này chỉ dùng khi phát triển và khi chạy CI. Chúng không được cài đặt cùng ứng dụng. Bảng chỉ liệt kê công cụ khai báo trực tiếp trong `package.json`. Phụ thuộc gián tiếp của chúng nằm trong `package-lock.json`.

| Công cụ | Phiên bản | Giấy phép | Mô tả | Nguồn |
|---|---|---|---|---|
| @types/node | 24.19.4 | MIT | Khai báo kiểu cho các API của Node.js | https://www.npmjs.com/package/@types/node/v/24.19.4 |
| @types/pg | 8.23.1 | MIT | Khai báo kiểu cho thư viện pg | https://www.npmjs.com/package/@types/pg/v/8.23.1 |
| pg | 8.23.1 | MIT | Kết nối PostgreSQL trong unit test của các file SQL | https://www.npmjs.com/package/pg/v/8.23.1 |
| typescript | 7.0.2 | Apache-2.0 | Kiểm tra kiểu của mã TypeScript | https://www.npmjs.com/package/typescript/v/7.0.2 |

## Quy tắc về giấy phép

- Mỗi thư viện và công cụ giữ nguyên giấy phép gốc.
- Thư viện đi kèm ứng dụng chỉ được dùng các giấy phép 0BSD, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC và MIT.
- Công cụ phát triển cũng chỉ được dùng các giấy phép này.
- Lệnh `npm run deps -- --check` báo lỗi khi gặp giấy phép khác, khi thư viện khai báo trực tiếp chưa có mô tả hoặc khi file này lệch với lock file.
- Ứng dụng không sao chép và không sửa mã nguồn của dự án khác.
