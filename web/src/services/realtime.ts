// SPDX-License-Identifier: Apache-2.0
import { Centrifuge } from "centrifuge";
import { core } from "./api";
import { keycloak, token } from "./auth";

export interface Notice {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  created_at: string;
  read_at: string | null;
}

type Message = { notification?: Notice } & Record<string, unknown>;

const handlers = new Set<(message: Message) => void>();

export function onMessage(handler: (message: Message) => void): () => void {
  handlers.add(handler);
  return () => handlers.delete(handler);
}

export function connect(roles: string[]): void {
  const scheme = location.protocol === "https:" ? "wss" : "ws";
  const client = new Centrifuge(`${scheme}://${location.host}/realtime/connection/websocket`, { getToken: token });
  for (const channel of [`user:kpi.${keycloak.subject}`, ...roles.map((role) => `role:${role}`)]) {
    const subscription = client.newSubscription(channel, {
      getToken: async () =>
        (await core<{ token: string }>("realtime/token", { method: "POST", body: JSON.stringify({ channel }) })).token,
    });
    subscription.on("publication", (context) => {
      handlers.forEach((handler) => handler(context.data as Message));
    });
    subscription.subscribe();
  }
  client.connect();
}

export function notices(): Promise<Notice[]> {
  return core<Notice[]>("notifications?limit=20");
}

export function markRead(id: string): Promise<Notice> {
  return core<Notice>(`notifications/${id}/read`, { method: "POST" });
}
