// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { FORM_READERS } from "../../../web/src/utils/officialForms.ts";
import { APP, BASE, eventually, KeycloakAdmin, pairs, psql, read, refresh, type Reply, send, signIn, type Tokens } from "./stack.ts";

export const PDF = "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n";

export class Session {
  readonly name: string;
  readonly sub: string;
  readonly official: number;
  private tokens: Tokens;
  private issued = Date.now();

  constructor(name: string, tokens: Tokens, officials: Map<string, string>) {
    this.name = name;
    this.tokens = tokens;
    this.sub = (JSON.parse(Buffer.from(tokens.access.split(".")[1]!, "base64url").toString()) as { sub: string }).sub;
    this.official = Number(officials.get(this.sub));
  }

  get refreshToken(): string {
    return this.tokens.refresh;
  }

  async token(): Promise<string> {
    if (Date.now() - this.issued > 40_000) {
      const reply = await refresh(this.tokens.refresh);
      assert.equal(reply.status, 200, reply.body);
      const body = reply.json() as { access_token: string; refresh_token: string };
      this.tokens = { access: body.access_token, refresh: body.refresh_token };
      this.issued = Date.now();
    }
    return this.tokens.access;
  }
}

export async function sessions(admin: KeycloakAdmin, names: string[]): Promise<Map<string, Session>> {
  const officials = pairs("SELECT user_id || '=' || id FROM kpi.officials");
  const people = new Map<string, Session>();
  for (const name of names) {
    const id = await admin.userId(name);
    const password = `${randomBytes(12).toString("base64url")}aA1!`;
    const reset = await admin.call("PUT", `/users/${id}/reset-password`, { type: "password", value: password, temporary: false });
    assert.equal(reset.status, 204, reset.body);
    people.set(name, new Session(name, await signIn(name, password), officials));
  }
  return people;
}

export async function api(user: Session, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(
    await send(method, `${BASE}/apps/${APP}/api/${path}`, { token: await user.token(), json, headers: { Prefer: "return=representation" } }),
  );
}

export async function core(user: Pick<Session, "token">, method: string, path: string, json?: unknown): Promise<Reply> {
  return read(await send(method, `${BASE}/core/${path}`, { token: await user.token(), json }));
}

export async function task(user: Session, description: string, key: string, skip?: string): Promise<string> {
  return eventually(async () => {
    const reply = await core(user, "GET", "tasks?limit=200");
    assert.equal(reply.status, 200, reply.body);
    const found = (reply.json() as { id: string; description: string; task_key: string }[]).find(
      (item) => item.description === description && item.task_key === key && item.id !== skip,
    );
    return found?.id;
  }, `việc ${key} của ${description} cho ${user.name}`);
}

export async function complete(user: Session, id: string, outcome: string): Promise<void> {
  const reply = await core(user, "POST", `tasks/${id}/complete`, { variables: { outcome } });
  assert.equal(reply.status, 204, reply.body);
}

export function stage(id: number): string {
  return psql(`SELECT stage FROM kpi.assignments WHERE id = ${id}`);
}

export async function reaches(id: number, wanted: string): Promise<void> {
  await eventually(async () => (stage(id) === wanted ? true : undefined), `việc số ${id} ở bước ${wanted}`);
}

export async function rpc(user: Session, name: string, json: Record<string, unknown>, status = 200): Promise<Reply> {
  const reply = await api(user, "POST", `rpc/${name}`, json);
  assert.equal(reply.status, status, reply.body);
  return reply;
}

export async function upload(owner: Pick<Session, "token">, name: string, type: string, content: string, wanted: string): Promise<string> {
  const bytes = Buffer.from(content);
  const declared = await core(owner, "POST", "files", { name, type, size: bytes.length });
  assert.equal(declared.status, 201, declared.body);
  const { id, upload_url: url } = declared.json() as { id: string; upload_url: string };
  const sent = await read(
    await send("PUT", new URL(url, BASE).toString(), { token: await owner.token(), body: bytes, headers: { "Content-Type": type } }),
  );
  assert.ok(sent.status < 300, sent.body);
  const status = await eventually(
    async () => {
      const reply = await core(owner, "GET", `files/${id}`);
      const value = (reply.json() as { status: string }).status;
      return ["clean", "infected"].includes(value) ? value : undefined;
    },
    `kết quả quét file ${name}`,
    180,
  );
  assert.equal(status, wanted);
  return id;
}

export async function share(owner: Session, file: string, reviewer: Session): Promise<void> {
  const reply = await core(owner, "PUT", `files/${file}/shares/users/${reviewer.sub}`);
  assert.equal(reply.status, 201, reply.body);
}

export async function storeForm(owner: Session, name: string, users: string[]): Promise<string> {
  const file = await upload(owner, name, "application/pdf", `${PDF}% ${name}\n`, "clean");
  const targets = [...new Set(users)].map((user) => `users/${user}`).concat(FORM_READERS.map((role) => `roles/${role}`));
  for (const target of targets) {
    const reply = await core(owner, "PUT", `files/${file}/shares/${target}`);
    assert.ok(reply.status < 300, `${target}: ${reply.status} ${reply.body}`);
  }
  return file;
}

export async function fileHash(user: Session, file: string): Promise<string> {
  const reply = await core(user, "POST", `files/${file}/download-url`);
  assert.equal(reply.status, 200, reply.body);
  const response = await fetch(new URL((reply.json() as { download_url: string }).download_url, BASE));
  assert.equal(response.status, 200);
  return createHash("sha256")
    .update(Buffer.from(await response.arrayBuffer()))
    .digest("hex");
}

export function notices(user: Session, key: string): number {
  return Number(psql(`SELECT count(*) FROM core.notifications WHERE recipient = '${user.sub}' AND dedup_key LIKE '${key}'`));
}

export async function submit(staff: Session, id: number, file: string): Promise<void> {
  const work = await task(staff, `Công việc số ${id}`, "work");
  await rpc(staff, "report_assignment", { task: id, done: 2, file_ids: [file] });
  await complete(staff, work, "done");
  await reaches(id, "submitted");
}

export async function review(head: Session, id: number, outcome: string, extra: Record<string, unknown> = {}): Promise<void> {
  const step = await task(head, `Công việc số ${id}`, "review");
  await rpc(head, "review_assignment", { task: id, outcome, ...extra });
  await complete(head, step, outcome);
  await reaches(id, outcome === "approve" ? "approved" : "open");
}
