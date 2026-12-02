// SPDX-License-Identifier: Apache-2.0
import { ApiError, core, coreCall, upload } from "./api";

export interface StoredFile {
  id: string;
  name: string;
  size: number;
  status: "pending_upload" | "pending_scan" | "clean" | "infected";
  malware?: string | null;
}

export const ACCEPTED = ".pdf,.jpg,.jpeg,.png,.webp,.txt,.csv,.docx,.xlsx";
const POLL = 1000;

export async function sendFile(file: File): Promise<StoredFile> {
  const declared = await core<{ id: string; upload_url: string }>("files", {
    method: "POST",
    body: JSON.stringify({ name: file.name, type: file.type, size: file.size }),
  });
  await upload(declared.upload_url, file);
  for (;;) {
    const stored = await core<StoredFile>(`files/${declared.id}`);
    if (stored.status === "clean" || stored.status === "infected") {
      return stored;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL));
  }
}

export function shareFile(id: string, user: string): Promise<void> {
  return coreCall(`files/${id}/shares/users/${user}`, { method: "PUT" });
}

export function shareFileWithRole(id: string, role: string): Promise<void> {
  return coreCall(`files/${id}/shares/roles/${role}`, { method: "PUT" });
}

export async function fileInfo(id: string): Promise<StoredFile | undefined> {
  try {
    return await core<StoredFile>(`files/${id}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return undefined;
    }
    throw error;
  }
}

export async function download(id: string): Promise<void> {
  const reply = await core<{ download_url: string }>(`files/${id}/download-url`, { method: "POST" });
  window.location.assign(reply.download_url);
}

export function size(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}
