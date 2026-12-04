// SPDX-License-Identifier: Apache-2.0
import { IdcardOutlined, LockOutlined, WarningOutlined } from "@ant-design/icons";
import { Button, Result } from "antd";
import { logout, username } from "../services/auth";

interface Props {
  kind: "insecure" | "role" | "unlinked" | "error";
  message?: string;
}

export function StartProblem({ kind, message }: Props) {
  if (kind === "insecure") {
    return (
      <Result
        className="start-problem"
        icon={<WarningOutlined />}
        title="Chưa đăng nhập được qua địa chỉ này"
        subTitle="Trình duyệt chỉ cho đăng nhập khi trang được mở bằng địa chỉ https:// hoặc bằng địa chỉ localhost. Hãy mở ứng dụng bằng địa chỉ https:// của hệ thống. Nếu hệ thống chưa có địa chỉ này, hãy báo người quản trị."
      />
    );
  }
  const account = username();
  const other = (
    <Button type="primary" onClick={logout} key="other">
      Đăng nhập bằng tài khoản khác
    </Button>
  );
  if (kind === "role") {
    return (
      <Result
        className="start-problem"
        icon={<LockOutlined />}
        title="Tài khoản chưa được cấp quyền dùng ứng dụng"
        subTitle={`Tài khoản ${account} chưa có vai trò nào trong ứng dụng Đánh giá KPI. Hãy đề nghị người quản trị hệ thống cấp một trong các vai trò công chức, trưởng phòng, tổ chức cán bộ, lãnh đạo hoặc cấp trên, rồi đăng nhập lại.`}
        extra={other}
      />
    );
  }
  if (kind === "unlinked") {
    return (
      <Result
        className="start-problem"
        icon={<IdcardOutlined />}
        title="Tài khoản chưa gắn với hồ sơ công chức"
        subTitle={`Tài khoản ${account} đã được cấp quyền nhưng chưa gắn với hồ sơ công chức nào trong ứng dụng. Hãy đề nghị bộ phận tổ chức cán bộ gắn tài khoản này với hồ sơ của bạn.`}
        extra={other}
      />
    );
  }
  return (
    <Result
      className="start-problem"
      icon={<WarningOutlined />}
      title="Chưa mở được ứng dụng"
      subTitle={`${message ?? "Máy chủ chưa trả lời."} Hãy tải lại trang sau ít phút.`}
      extra={[
        <Button type="primary" onClick={() => location.reload()} key="reload">
          Tải lại trang
        </Button>,
        <Button onClick={logout} key="logout">
          Đăng xuất
        </Button>,
      ]}
    />
  );
}
