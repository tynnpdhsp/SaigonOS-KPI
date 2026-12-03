// SPDX-License-Identifier: Apache-2.0
import { UploadOutlined } from "@ant-design/icons";
import { App, Button, Modal, Upload } from "antd";
import { useState } from "react";
import { useDirectory } from "../../app/directory";
import { raterOf } from "../../app/people";
import type { AnnualCase } from "../../model/annual";
import { saveDossier } from "../../services/annual";
import { sendFile, shareFile } from "../../services/files";

export type DossierFile = "minutes" | "party";

interface Props {
  kind: DossierFile | undefined;
  people: AnnualCase[];
  year: number;
  onClose: () => void;
  onDone: () => void;
}

const TITLES: Record<DossierFile, string> = {
  minutes: "Gắn biên bản họp nhận xét, đánh giá",
  party: "Gắn ý kiến nhận xét, đánh giá của cấp ủy",
};

export function DossierFileModal({ kind, people, year, onClose, onDone }: Props) {
  const { officials, units } = useDirectory();
  const { message, modal } = App.useApp();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const targets = kind === "party" ? people.filter((item) => item.needsParty) : people;

  async function attach() {
    if (!kind || !file) {
      message.error("Hãy chọn file PDF");
      return;
    }
    setBusy(true);
    try {
      const stored = await sendFile(file);
      if (stored.status !== "clean") {
        throw new Error(`File ${file.name} có mã độc nên không gắn vào hồ sơ được`);
      }
      const raters = new Set(targets.flatMap((item) => raterOf(item.official, officials, units)?.user_id ?? []));
      for (const user of raters) {
        await shareFile(stored.id, user);
      }
      const failed: string[] = [];
      for (const item of targets) {
        try {
          await saveDossier(item, year, kind === "minutes" ? { minutes_file: stored.id } : { party_file: stored.id });
        } catch (error) {
          failed.push(`${item.official.full_name}: ${(error as Error).message}`);
        }
      }
      if (failed.length) {
        modal.warning({
          title: `Đã gắn cho ${targets.length - failed.length}/${targets.length} người`,
          content: (
            <ul className="dash-list">
              {failed.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ),
        });
      } else {
        message.success(`Đã gắn file ${file.name} vào hồ sơ của ${targets.length} người.`);
      }
      setFile(undefined);
      onDone();
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={kind ? TITLES[kind] : ""}
      open={kind !== undefined}
      width={620}
      okText="Tải lên và gắn"
      cancelText="Đóng"
      okButtonProps={{ disabled: !file || targets.length === 0 }}
      confirmLoading={busy}
      onOk={() => void attach()}
      onCancel={() => {
        setFile(undefined);
        onClose();
      }}
    >
      <p className="muted">
        {kind === "party"
          ? "Chỉ người đứng đầu và cấp phó của người đứng đầu cơ quan cần ý kiến của cấp ủy (điểm c khoản 1, khoản 2 Điều 21)."
          : "Một cuộc họp thường nhận xét, đánh giá nhiều người, nên một biên bản gắn được cho tất cả những người đã chọn."}{" "}
        File được chia sẻ cho người có thẩm quyền xếp loại.
      </p>
      <Upload
        accept=".pdf,application/pdf"
        maxCount={1}
        beforeUpload={(chosen) => {
          setFile(chosen);
          return false;
        }}
        onRemove={() => setFile(undefined)}
        fileList={file ? [{ uid: "chosen", name: file.name, status: "done" }] : []}
      >
        <Button icon={<UploadOutlined />}>Chọn file PDF</Button>
      </Upload>
      <div className="form-label top-gap">Gắn cho {targets.length} người</div>
      <div className="muted">{targets.map((item) => item.official.full_name).join(", ") || "Không có ai cần loại file này"}</div>
    </Modal>
  );
}
