// SPDX-License-Identifier: Apache-2.0
import { Button, Drawer, Grid, Input, Spin } from "antd";
import { Fragment, type ReactNode, useEffect, useRef, useState } from "react";
import { useDirectory } from "../app/directory";
import { HISTORY_LIMIT } from "../agent/agent";
import { type AgentSettings, agentSettings, askAssistant, type ChatTurn, type KeyStatus, keyStatus, TOOL_LABELS } from "../services/agent";
import { Strip } from "./Strip";

interface Props {
  open: boolean;
  onClose: () => void;
}

function labels(tools: string[]): string {
  return [...new Set(tools.map((tool) => TOOL_LABELS[tool] ?? tool))].join(", ");
}

export function AnswerText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (items.length > 0) {
      blocks.push(
        <ul key={`list-${blocks.length}`}>
          {items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>,
      );
      items = [];
    }
  };
  for (const line of text.split("\n").map((value) => value.trim())) {
    if (line.startsWith("- ")) {
      items.push(line.slice(2));
    } else {
      flush();
      if (line) {
        blocks.push(<p key={`text-${blocks.length}`}>{line}</p>);
      }
    }
  }
  flush();
  return <div className="answer-text">{blocks}</div>;
}

export function AssistantPanel({ open, onClose }: Props) {
  const directory = useDirectory();
  const wide = Grid.useBreakpoint().md ?? true;
  const [settings, setSettings] = useState<AgentSettings>();
  const [status, setStatus] = useState<KeyStatus>();
  const [loadError, setLoadError] = useState<string>();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<string[]>([]);
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setLoadError(undefined);
    Promise.all([agentSettings(), keyStatus()])
      .then(([loaded, key]) => {
        setSettings(loaded);
        setStatus(key);
      })
      .catch((reason: Error) => setLoadError(reason.message));
  }, [open]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [turns, busy, live]);

  const closed = [...directory.periods].reverse().find((period) => period.kind === "month" && period.status === "closed");
  const year = directory.current?.year ?? new Date().getFullYear();
  const suggestions = [
    closed ? `Vì sao tháng ${closed.number}/${closed.year} tôi được số điểm này?` : "Điểm tạm tính tháng này của tôi là bao nhiêu?",
    "Công việc nào của tôi đang trễ hạn hoặc sắp tới hạn?",
    `Sản phẩm nào trong danh mục năm ${year} có hệ số cao nhất?`,
  ];
  const ready = settings?.enabled === true && status?.configured === true;

  async function send(text: string) {
    const asked = text.trim();
    if (!asked || !settings || busy) {
      return;
    }
    const before = turns.slice(-HISTORY_LIMIT);
    setTurns([...turns, { role: "user", content: asked }]);
    setQuestion("");
    setError(undefined);
    setLive([]);
    setBusy(true);
    try {
      const answer = await askAssistant(directory, settings, asked, before, (step) => setLive((tools) => [...tools, ...step.tools]));
      setTurns((current) => [...current, answer]);
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
      setLive([]);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size={wide ? 480 : "100%"}
      title="Trợ lý"
      className="assistant"
      extra={
        turns.length > 0 && (
          <Button size="small" disabled={busy} onClick={() => setTurns([])}>
            Cuộc trò chuyện mới
          </Button>
        )
      }
      footer={
        <div className="assistant-footer">
          <div className="assistant-input">
            <Input.TextArea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              onPressEnter={(event) => {
                if (!event.shiftKey) {
                  event.preventDefault();
                  void send(question);
                }
              }}
              autoSize={{ minRows: 1, maxRows: 5 }}
              maxLength={1000}
              disabled={!ready || busy}
              placeholder={ready ? "Nhập câu hỏi" : undefined}
              aria-label="Câu hỏi cho trợ lý"
            />
            <Button type="primary" disabled={!ready || !question.trim()} loading={busy} onClick={() => void send(question)}>
              Gửi
            </Button>
          </div>
          <span className="muted assistant-note">AI có thể mắc lỗi, hãy đối chiếu lại các thông tin quan trọng.</span>
        </div>
      }
    >
      {loadError && <Strip tone="error">{loadError}</Strip>}
      {settings && !settings.enabled && <Strip tone="warn">Trợ lý đang tắt cho cả cơ quan.</Strip>}
      {settings?.enabled && status && !status.configured && (
        <Strip tone="warn">Máy chủ chưa được cài đặt khóa của dịch vụ AI nên trợ lý chưa dùng được.</Strip>
      )}
      {!settings && !loadError && <Spin />}
      {ready && turns.length === 0 && (
        <div className="assistant-suggestions">
          <p className="muted">Ví dụ câu hỏi:</p>
          {suggestions.map((text) => (
            <Button key={text} block onClick={() => void send(text)}>
              {text}
            </Button>
          ))}
        </div>
      )}
      <div className="assistant-turns">
        {turns.map((turn, index) => (
          <Fragment key={index}>
            {turn.role === "user" ? (
              <div className="turn user">{turn.content}</div>
            ) : (
              <div className="turn reply">
                <AnswerText text={turn.content} />
                {turn.tools && turn.tools.length > 0 && <p className="muted turn-tools">Đã tra: {labels(turn.tools)}.</p>}
              </div>
            )}
          </Fragment>
        ))}
        {busy && (
          <div className="turn reply pending">
            <Spin size="small" />
            <span>{live.length > 0 ? `Đang tra ${labels(live)}` : "Đang đọc câu hỏi"}</span>
          </div>
        )}
        {error && <Strip tone="error">{error}</Strip>}
        <div ref={end} />
      </div>
    </Drawer>
  );
}
