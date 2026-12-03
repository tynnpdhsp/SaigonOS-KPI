// SPDX-License-Identifier: Apache-2.0
import { core, coreCall } from "./api";

export interface FlowTask {
  id: string;
  name: string;
  description: string | null;
  task_key: string;
  due: string | null;
}

const PROCESS = "kpi.assignment";
const TRIES = 20;
const WAIT = 500;

export async function startFlow(variables: { assignment_id?: number; request_id?: number }): Promise<void> {
  await core(`processes/${PROCESS}/start`, { method: "POST", body: JSON.stringify({ variables }) });
}

export async function startAppeal(appeal_id: number): Promise<void> {
  await core("processes/kpi.appeal/start", { method: "POST", body: JSON.stringify({ variables: { appeal_id } }) });
}

export function flowTasks(): Promise<FlowTask[]> {
  return core<FlowTask[]>("tasks?limit=200");
}

export async function finishStep(id: number, key: string, outcome: string): Promise<void> {
  const suffix = ` số ${id}`;
  for (let attempt = 0; attempt < TRIES; attempt += 1) {
    const step = (await flowTasks()).find((item) => item.task_key === key && (item.description ?? "").endsWith(suffix));
    if (step) {
      await coreCall(`tasks/${step.id}/complete`, { method: "POST", body: JSON.stringify({ variables: { outcome } }) });
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, WAIT));
  }
  throw new Error("Đã lưu nhưng chưa thấy bước này trong quy trình. Hãy tải lại trang sau ít giây rồi gửi lại.");
}
