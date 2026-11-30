// SPDX-License-Identifier: Apache-2.0
import { Button, Modal } from "antd";
import { useEffect, useState } from "react";
import { login } from "../services/auth";

const LOGIN_AFTER = 5;

export function SessionExpired() {
  const [seconds, setSeconds] = useState(LOGIN_AFTER);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value - 1), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (seconds <= 0) {
      login();
    }
  }, [seconds]);
  return (
    <Modal
      open
      closable={false}
      maskClosable={false}
      keyboard={false}
      title="Phiên đăng nhập đã kết thúc"
      footer={
        <Button type="primary" onClick={login}>
          Đăng nhập lại
        </Button>
      }
    >
      <p>Phiên làm việc đã hết hạn, hoặc tài khoản đang bị khóa.</p>
      <p>Hệ thống đưa bạn về màn hình đăng nhập sau {Math.max(seconds, 0)} giây.</p>
    </Modal>
  );
}
