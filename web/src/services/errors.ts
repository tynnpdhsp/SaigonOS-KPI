// SPDX-License-Identifier: Apache-2.0
export interface ErrorBody {
  code?: string;
  message?: unknown;
  detail?: unknown;
}

const BUSY = "Máy chủ đang bận hoặc tạm thời không trả lời. Hãy thử lại sau ít giây.";
const DENIED = "Tài khoản của bạn không được phép thực hiện thao tác này.";
const RELOAD = "Không thực hiện được thao tác này. Hãy tải lại trang rồi thử lại.";

const DATABASE: [RegExp, string][] = [
  [/permission denied|row-level security/i, DENIED],
  [/duplicate key value/i, "Dữ liệu này đã có nên không lưu trùng được."],
  [/update or delete on table .* violates foreign key/i, "Dữ liệu này đang được dùng ở nơi khác nên không xóa được."],
  [/violates foreign key/i, "Dữ liệu liên quan không còn nữa. Hãy tải lại trang rồi thử lại."],
  [/violates not-null constraint/i, "Còn thiếu thông tin bắt buộc."],
  [/violates check constraint/i, "Dữ liệu nhập vào không hợp lệ."],
  [/invalid input|out of range|value too long/i, "Dữ liệu nhập vào không đúng định dạng."],
  [/statement timeout/i, "Thao tác chạy quá lâu nên đã dừng. Hãy thử lại sau."],
  [/could not serialize|deadlock detected/i, "Dữ liệu vừa được người khác thay đổi. Hãy tải lại trang rồi thử lại."],
];

const ATTACK = "Hệ thống chặn thao tác này vì nội dung có dấu hiệu tấn công. Hãy bỏ các ký tự lạ rồi thử lại.";
const FIREWALL: Record<number, string> = {
  400: "Nội dung gửi đi không đúng định dạng nên hệ thống không kiểm tra được.",
  413: "Nội dung gửi đi lớn hơn 1 MB nên hệ thống không kiểm tra được.",
};

export function explain(status: number, body?: ErrorBody): string {
  if (status === 502 || status === 503 || status === 504) {
    return BUSY;
  }
  if (status === 429) {
    return "Bạn gửi quá nhiều yêu cầu trong thời gian ngắn. Hãy chờ ít giây rồi thử lại.";
  }
  if (body?.code === "SGN03") {
    return DENIED;
  }
  if (body?.code === "SGN04") {
    return FIREWALL[status] ?? ATTACK;
  }
  const text = typeof body?.message === "string" ? body.message : typeof body?.detail === "string" ? body.detail : "";
  const known = DATABASE.find(([pattern]) => pattern.test(text));
  if (known) {
    return known[1];
  }
  if (text && !body?.code?.startsWith("PGRST")) {
    return text;
  }
  if (status === 413) {
    return "File lớn hơn giới hạn của hệ thống.";
  }
  if (status === 404) {
    return "Không tìm thấy dữ liệu. Có thể dữ liệu đã bị xóa hoặc bạn không có quyền xem.";
  }
  if (status === 401 || status === 403) {
    return DENIED;
  }
  if (status >= 500) {
    return "Máy chủ gặp lỗi khi xử lý yêu cầu. Hãy thử lại sau.";
  }
  return RELOAD;
}
