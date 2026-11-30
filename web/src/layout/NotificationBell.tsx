// SPDX-License-Identifier: Apache-2.0
import { BellOutlined } from "@ant-design/icons";
import { Badge, Button, Empty, Popover } from "antd";
import { useEffect, useState } from "react";
import { BASE } from "../app/routes";
import { markRead, type Notice, notices, onMessage } from "../services/realtime";
import { dateTime } from "../utils/format";

export function NotificationBell({ go }: { go: (path: string) => void }) {
  const [items, setItems] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    notices()
      .then((list) =>
        setItems((current) => [...current, ...list.filter((item) => !current.some((seen) => seen.id === item.id))]),
      )
      .catch(() => setItems((current) => current));
    return onMessage((message) => {
      const notice = message.notification;
      if (notice) {
        setItems((current) => [notice, ...current.filter((item) => item.id !== notice.id)]);
      }
    });
  }, []);

  async function choose(notice: Notice) {
    setOpen(false);
    if (!notice.read_at) {
      const read = await markRead(notice.id);
      setItems((current) => current.map((item) => (item.id === read.id ? read : item)));
    }
    if (notice.link?.startsWith(BASE)) {
      go(notice.link.slice(BASE.length));
    }
  }

  const unread = items.filter((item) => !item.read_at).length;
  const content = items.length ? (
    <div className="notice-list">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={item.read_at ? "notice" : "notice unread"}
          onClick={() => void choose(item)}
        >
          <div className="notice-title">{item.title}</div>
          {item.body && <div className="notice-body">{item.body}</div>}
          <div className="notice-time">{dateTime(item.created_at)}</div>
        </button>
      ))}
    </div>
  ) : (
    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có thông báo" />
  );

  return (
    <Popover
      content={content}
      title="Thông báo"
      trigger="click"
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
    >
      <Badge count={unread} offset={[-6, 6]}>
        <Button type="text" size="large" className="bell" icon={<BellOutlined />} aria-label="Thông báo" />
      </Badge>
    </Popover>
  );
}
