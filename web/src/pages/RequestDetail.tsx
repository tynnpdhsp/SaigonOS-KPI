// SPDX-License-Identifier: Apache-2.0
import { App, Button, Col, Descriptions, Result, Row, Skeleton, Space, Tag } from "antd";
import { type ReactNode, useState } from "react";
import { useDirectory } from "../app/directory";
import { nameOf } from "../app/people";
import { idOf, type PageProps } from "../app/routes";
import { DecidePanel } from "../components/actions/DecidePanel";
import { LoadError } from "../components/LoadError";
import { PageHead } from "../components/PageHead";
import { Panel } from "../components/Panel";
import { Strip } from "../components/Strip";
import { useLiveVersion } from "../hooks/useLiveVersion";
import { useLoad } from "../hooks/useLoad";
import { periodName, REQUEST_STATUS, requestStatusOf } from "../model/status";
import type { Product, WorkAction, WorkRequest } from "../model/types";
import { get, remove } from "../services/api";
import { startFlow } from "../services/workflow";
import { date, dateTime, number } from "../utils/format";

export function RequestDetail({ go, path }: PageProps) {
  const id = idOf(path);
  const { me, officials, periods } = useDirectory();
  const { message, modal } = App.useApp();
  const version = useLiveVersion();
  const [busy, setBusy] = useState(false);
  const loaded = useLoad(async () => {
    const [request] = await get<WorkRequest[]>(`work_requests?id=eq.${id}`);
    if (!request) {
      return null;
    }
    const [decisions, products] = await Promise.all([
      get<WorkAction[]>(`work_actions?request_id=eq.${id}&committed_at=not.is.null&order=committed_at.desc`),
      request.product_id
        ? get<Product[]>(
            `catalog_products?id=eq.${request.product_id}&select=id,catalog_id,level,task,output,coefficient,needs_file`,
          )
        : Promise.resolve([]),
    ]);
    return { request, decision: decisions[0], product: products[0] };
  }, [id, version]);

  if (loaded.error) {
    return <LoadError message={loaded.error} onRetry={loaded.reload} />;
  }
  if (loaded.data === undefined) {
    return <Skeleton active paragraph={{ rows: 8 }} />;
  }
  if (loaded.data === null) {
    return (
      <Result
        status="404"
        title={`Không có đề xuất số ${id}`}
        subTitle="Đề xuất không có hoặc nằm ngoài phạm vi bạn được xem."
        extra={<Button onClick={() => go("my-tasks")}>Về danh sách công việc của tôi</Button>}
      />
    );
  }

  const { request, decision, product } = loaded.data;
  const state = requestStatusOf(request);
  const mine = request.official_id === me.id;
  const period = periods.find((item) => item.id === request.period_id);

  async function resend() {
    setBusy(true);
    try {
      await startFlow({ request_id: request.id });
      message.success(`Đã gửi đề xuất số ${request.id}.`);
      setTimeout(loaded.reload, 1500);
    } catch (error) {
      message.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function withdraw() {
    modal.confirm({
      title: `Rút đề xuất số ${request.id}?`,
      content: "Đề xuất chưa gửi sẽ bị xóa.",
      okText: "Rút đề xuất",
      cancelText: "Đóng",
      onOk: async () => {
        await remove(`work_requests?id=eq.${request.id}`);
        message.success(`Đã rút đề xuất số ${request.id}.`);
        go("my-tasks");
      },
    });
  }

  let title = "Tình trạng";
  let action: ReactNode;
  if (state === "pending" && request.reviewer_id === me.id) {
    title = "Duyệt đề xuất";
    action = <DecidePanel request={request} onDone={loaded.reload} />;
  } else if (state === "unsent") {
    action = (
      <>
        <Strip tone="warn">Đề xuất đã lưu nhưng chưa gửi cho người duyệt.</Strip>
        {mine && (
          <Space>
            <Button type="primary" loading={busy} onClick={() => void resend()}>
              Gửi lại
            </Button>
            <Button onClick={withdraw}>Rút đề xuất</Button>
          </Space>
        )}
      </>
    );
  } else if (state === "pending") {
    action = <Strip>Đang chờ {nameOf(officials, request.reviewer_id)} duyệt.</Strip>;
  } else if (state === "accepted") {
    action = (
      <Strip tone="ok">
        Đề xuất đã được chấp nhận ngày {date(request.decided_at)} thành{" "}
        <a onClick={() => go(`tasks/${request.assignment_id}`)}>công việc số {request.assignment_id}</a>.
      </Strip>
    );
  } else {
    action = (
      <Strip tone="error">
        <strong>Đề xuất không được chấp nhận ngày {date(request.decided_at)}.</strong>
        {decision?.reason && <div>Lý do: {decision.reason}</div>}
      </Strip>
    );
  }

  return (
    <>
      <PageHead title={`Đề xuất công việc phát sinh số ${request.id}`} text={request.title}>
        <Tag color={REQUEST_STATUS[state].color} className="head-tag">
          {REQUEST_STATUS[state].label}
        </Tag>
        <Button onClick={() => go(mine ? "my-tasks" : "team-tasks")}>Quay lại danh sách</Button>
      </PageHead>
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={15}>
          <Panel title="Nội dung đề xuất">
            <Descriptions column={{ xs: 1, sm: 1, md: 1, lg: 1, xl: 1, xxl: 2 }} size="middle" className="task-facts">
              <Descriptions.Item label="Người đề xuất">{nameOf(officials, request.official_id)}</Descriptions.Item>
              <Descriptions.Item label="Kỳ đánh giá">{period ? periodName(period) : "–"}</Descriptions.Item>
              <Descriptions.Item label="Sản phẩm đầu ra">{request.output}</Descriptions.Item>
              <Descriptions.Item label="Số lượng">{number(request.quantity, 2)}</Descriptions.Item>
              <Descriptions.Item label="Căn cứ" span="filled">
                {product ? `Theo danh mục: ${product.task}` : "Ngoài danh mục"}
              </Descriptions.Item>
              <Descriptions.Item label="Hệ số">
                {number(product?.coefficient ?? request.coefficient, 2)}
              </Descriptions.Item>
              <Descriptions.Item label="Hạn hoàn thành">{date(request.due_on)}</Descriptions.Item>
              <Descriptions.Item label="Ngày lập">{dateTime(request.created_at)}</Descriptions.Item>
              <Descriptions.Item label="Người duyệt">{nameOf(officials, request.reviewer_id)}</Descriptions.Item>
              <Descriptions.Item label="Lý do" span="filled">
                {request.reason}
              </Descriptions.Item>
            </Descriptions>
          </Panel>
        </Col>
        <Col xs={24} xl={9}>
          <Panel title={title}>{action}</Panel>
        </Col>
      </Row>
    </>
  );
}
