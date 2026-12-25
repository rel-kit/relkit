/** The private bridge of a running notifications application, as the Inspector calls it. */
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NotificationsServer } from "./notifications-server-fixture.ts";

/**
 * Calls the application through the private bridge, as the Inspector does.
 * @param server - The application under `relkit dev`, with the inspector enabled.
 * @param path - The path below the bridge's API.
 * @param body - The body of an action; without one the call reads.
 * @returns The status, the answer, and the answer as it was sent.
 */
export async function callBridge(server: NotificationsServer, path: string, body?: object) {
  const folder = join(server.root, ".relkit/connections");
  const [file] = await readdir(folder);
  const session = JSON.parse(await readFile(join(folder, file!), "utf8")) as Record<string, string>;
  const headers = {
    authorization: `Bearer ${session["token"]}`,
    "content-type": "application/json",
    "x-relkit-project-id": session["projectId"]!,
    "x-relkit-session-id": session["sessionId"]!,
  };
  const url = `${session["endpoint"]}/_relkit/v1`;
  const call = async (target: string, init: RequestInit = {}) => {
    const response = await fetch(`${url}${target}`, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string>) },
    });
    const text = await response.text();
    return { status: response.status, text, body: JSON.parse(text) as Record<string, any> };
  };
  if (body === undefined) return call(path);
  const { generationId, graphHash } = (await call("/graph")).body;
  return call(path, {
    method: "POST",
    headers: { "x-relkit-generation-id": generationId },
    body: JSON.stringify({ generationId, graphHash, idempotencyKey: crypto.randomUUID(), ...body }),
  });
}
