// SPDX-License-Identifier: Apache-2.0
import { App, InputNumber, Modal } from "antd";
import { useEffect, useState } from "react";
import type { CatalogProduct, ComplexityGroup } from "../../model/types";
import { patch, post, remove } from "../../services/api";

const LEVELS = [1, 2, 3, 4, 5];

interface Props {
  open: boolean;
  catalog: number;
  groups: ComplexityGroup[];
  products: CatalogProduct[];
  onClose: () => void;
  onDone: () => void;
}

export function GroupsForm({ open, catalog, groups, products, onClose, onDone }: Props) {
  const { message } = App.useApp();
  const [values, setValues] = useState<Record<number, number | null>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setValues(Object.fromEntries(LEVELS.map((level) => [level, groups.find((group) => group.level === level)?.max_points ?? null])));
    }
  }, [open]);

  async function save() {
    setBusy(true);
    try {
      for (const level of LEVELS) {
        const stored = groups.find((group) => group.level === level);
        const value = values[level] ?? null;
        if (stored && value === null) {
          await remove(`complexity_groups?catalog_id=eq.${catalog}&level=eq.${level}`);
        } else if (stored && value !== stored.max_points) {
          await patch(`complexity_groups?catalog_id=eq.${catalog}&level=eq.${level}`, { max_points: value });
        } else if (!stored && value !== null) {
          await post("complexity_groups", { catalog_id: catalog, level, max_points: value });
        }
      }
      message.success("Đã lưu khung điểm.");
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title="Sửa khung điểm theo nhóm" open={open} okText="Lưu" cancelText="Đóng" confirmLoading={busy} onOk={() => void save()} onCancel={onClose}>
      <p className="muted">Nhóm có độ phức tạp càng cao thì khung điểm tối đa càng lớn. Để trống ô của nhóm không dùng.</p>
      <div className="groups-form">
        {LEVELS.map((level) => {
          const used = products.filter((product) => product.level === level).length;
          return (
            <label key={level}>
              <span className="form-label">Nhóm {level}</span>
              <InputNumber
                value={values[level]}
                min={1}
                step={10}
                decimalSeparator=","
                placeholder="Không dùng"
                onChange={(next) => {
                  if (next !== null || used === 0) {
                    setValues((current) => ({ ...current, [level]: next === null ? null : Number(next) }));
                  }
                }}
                style={{ width: "100%" }}
              />
              <span className="muted">{used > 0 ? `${used} sản phẩm` : "Chưa có sản phẩm"}</span>
            </label>
          );
        })}
      </div>
    </Modal>
  );
}
