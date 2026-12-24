/** Reads what `relkit dev` records of the notifications application, for tests of what it may hold. */
import { expect } from "bun:test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NotificationsServer } from "./notifications-server-fixture.ts";

/** Everything the inspector collects, and everything printed. */
async function recorded(server: NotificationsServer): Promise<string> {
  const connections = join(server.root, ".relkit/connections");
  const [file] = await readdir(connections);
  const { endpoint, token, projectId, sessionId } = JSON.parse(
    await readFile(join(connections, file!), "utf8"),
  ) as Record<string, string>;
  const pages: string[] = [];
  for (let after = 0; ;) {
    const page = await fetch(`${endpoint}/_relkit/bridge/v1/records?after=${after}`, {
      headers: {
        authorization: `Bearer ${token}`,
        "x-relkit-project-id": projectId!,
        "x-relkit-session-id": sessionId!,
      },
    });
    const text = await page.text();
    const { records } = JSON.parse(text) as { readonly records: readonly { sequence: number }[] };
    if (records.length === 0) return [...pages, server.output()].join("\n");
    pages.push(text);
    after = records.at(-1)!.sequence;
  }
}

/**
 * What was recorded, once it has each of the words.
 * @param server - The application under `relkit dev`, with the inspector enabled.
 * @param words - What a test waits for; it fails where one never comes.
 * @returns The records and the output as one text.
 */
export async function recordedWith(
  server: NotificationsServer,
  ...words: string[]
): Promise<string> {
  let text = "";
  for (let attempt = 0; attempt < 100; attempt += 1) {
    text = await recorded(server);
    if (words.every((word) => text.includes(word))) break;
    await Bun.sleep(100);
  }
  for (const word of words) expect(text).toContain(word);
  return text;
}
