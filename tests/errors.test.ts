// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { test } from "node:test";
import { explain } from "../web/src/services/errors.ts";

test("messages written by the database functions of the app reach the user as they are", () => {
  const message = "Danh mục đã được phê duyệt nên không sửa được. Hãy lập danh mục mới.";
  assert.equal(explain(400, { code: "P0001", message }), message);
  assert.equal(explain(404, { code: "PT404", message: "Không có công việc số 12." }), "Không có công việc số 12.");
  assert.equal(explain(422, { detail: "Thiếu file." }), "Thiếu file.");
});

test("default messages of PostgreSQL in English become plain Vietnamese", () => {
  const cases: [number, string, string][] = [
    [403, "permission denied for table assignments", "Tài khoản của bạn không được phép thực hiện thao tác này."],
    [403, 'new row violates row-level security policy for table "work_logs"', "Tài khoản của bạn không được phép thực hiện thao tác này."],
    [409, 'duplicate key value violates unique constraint "units_code_key"', "Dữ liệu này đã có nên không lưu trùng được."],
    [409, 'update or delete on table "products" violates foreign key constraint "x" on table "assignments"', "Dữ liệu này đang được dùng ở nơi khác nên không xóa được."],
    [409, 'insert or update on table "assignments" violates foreign key constraint "x"', "Dữ liệu liên quan không còn nữa. Hãy tải lại trang rồi thử lại."],
    [400, 'null value in column "title" of relation "assignments" violates not-null constraint', "Còn thiếu thông tin bắt buộc."],
    [400, 'new row for relation "products" violates check constraint "x"', "Dữ liệu nhập vào không hợp lệ."],
    [400, 'invalid input syntax for type integer: "abc"', "Dữ liệu nhập vào không đúng định dạng."],
    [500, "canceling statement due to statement timeout", "Thao tác chạy quá lâu nên đã dừng. Hãy thử lại sau."],
    [500, "deadlock detected", "Dữ liệu vừa được người khác thay đổi. Hãy tải lại trang rồi thử lại."],
  ];
  for (const [status, message, expected] of cases) {
    assert.equal(explain(status, { code: "42501", message }), expected, message);
  }
});

test("errors of the gateway and the server never show a bare status code", () => {
  for (const status of [502, 503, 504]) {
    assert.equal(explain(status, { message: "Hệ thống đang bận." }), "Máy chủ đang bận hoặc tạm thời không trả lời. Hãy thử lại sau ít giây.");
  }
  assert.equal(explain(429), "Bạn gửi quá nhiều yêu cầu trong thời gian ngắn. Hãy chờ ít giây rồi thử lại.");
  assert.equal(explain(413), "File lớn hơn giới hạn của hệ thống.");
  assert.equal(explain(404), "Không tìm thấy dữ liệu. Có thể dữ liệu đã bị xóa hoặc bạn không có quyền xem.");
  assert.equal(explain(500), "Máy chủ gặp lỗi khi xử lý yêu cầu. Hãy thử lại sau.");
  assert.equal(explain(400, { code: "PGRST102", message: "Empty or invalid json" }), "Không thực hiện được thao tác này. Hãy tải lại trang rồi thử lại.");
  for (const status of [400, 401, 403, 404, 409, 413, 422, 429, 500, 502, 503, 504]) {
    assert.doesNotMatch(explain(status), /\d{3}/);
  }
});

test("refusals of the access rules and the firewall are worded for people who use the app", () => {
  assert.equal(explain(403, { code: "SGN03", message: "Lời gọi không đạt luật truy cập" }), "Tài khoản của bạn không được phép thực hiện thao tác này.");
  assert.equal(
    explain(403, { code: "SGN04", message: "Tường lửa ứng dụng web đã chặn lời gọi này vì có dấu hiệu tấn công." }),
    "Hệ thống chặn thao tác này vì nội dung có dấu hiệu tấn công. Hãy bỏ các ký tự lạ rồi thử lại.",
  );
  assert.equal(explain(413, { code: "SGN04" }), "Nội dung gửi đi lớn hơn 1 MB nên hệ thống không kiểm tra được.");
});
