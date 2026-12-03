// SPDX-License-Identifier: Apache-2.0
import { App, Modal } from "antd";
import { useState } from "react";
import { rpc } from "../../services/api";
import type { CatalogFile } from "../../utils/catalogFile";
import { number } from "../../utils/format";
import { FactStrip } from "../FactStrip";
import { Strip } from "../Strip";

interface Props {
  catalog: number;
  name: string | undefined;
  parsed: CatalogFile | undefined;
  onClose: () => void;
  onDone: () => void;
}

export function CatalogImport({ catalog, name, parsed, onClose, onDone }: Props) {
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  const standard = parsed?.products.find((item) => item.is_standard);

  async function save() {
    if (!parsed) {
      return;
    }
    setBusy(true);
    try {
      const count = await rpc<number>("import_catalog", { catalog, groups: parsed.groups, products: parsed.products });
      message.success(`Đã nhập ${count} sản phẩm từ file ${name}.`);
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Nhập danh mục từ file Excel"
      open={parsed !== undefined}
      width={680}
      okText="Thay nội dung danh mục"
      cancelText="Đóng"
      okButtonProps={{ disabled: !parsed || parsed.errors.length > 0 || parsed.products.length === 0 }}
      confirmLoading={busy}
      onOk={() => void save()}
      onCancel={onClose}
    >
      {parsed && (
        <div className="stack">
          <FactStrip
            columns={3}
            items={[
              { label: "File", value: name ?? "" },
              { label: "Số nhóm", value: number(parsed.groups.length, 0) },
              { label: "Số sản phẩm", value: number(parsed.products.length, 0) },
            ]}
          />
          {parsed.errors.length > 0 ? (
            <Strip tone="error">
              <strong>File có {parsed.errors.length} lỗi, hãy sửa rồi chọn lại file.</strong>
              <ul className="dash-list">
                {parsed.errors.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Strip>
          ) : (
            <Strip>
              Sản phẩm chuẩn: {standard ? standard.task : "chưa có"}. Toàn bộ nhóm và sản phẩm hiện có của danh mục sẽ được thay bằng nội dung của
              file. Hệ số quy đổi do ứng dụng tính lại.
            </Strip>
          )}
        </div>
      )}
    </Modal>
  );
}
