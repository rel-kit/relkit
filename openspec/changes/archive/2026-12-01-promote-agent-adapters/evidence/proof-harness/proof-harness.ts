/**
 * Drives a built RelKit server over its public RPC: `start` runs each agent until it waits for an
 * approval and records the waiting revision; `resume` (after a restart) checks the same revision is
 * loaded, resumes it and waits for the final answer.
 *   bun proof-harness.ts <start|resume> <baseUrl> <stateFile> <specJson>
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { createClient } from "@relkit/client";
import { createOperationId } from "relkit/realtime";

interface Case {
  readonly agentId: string;
  readonly threadId: string;
  readonly payload: unknown;
  readonly resume: unknown;
  readonly expectText: string;
}

const [phase, baseUrlArg, stateFileArg, specJson] = process.argv.slice(2) as [string, string, string, string];
const cases = JSON.parse(specJson) as Case[];
// Only a local proof server: the base URL is one of these loopback origins, never the argument itself.
const loopbackOrigins = Array.from({ length: 1000 }, (_, i) => `http://127.0.0.1:${4000 + i}`);
const baseUrl = loopbackOrigins[loopbackOrigins.indexOf(baseUrlArg)];
if (baseUrl === undefined) throw new Error("The base URL must be http://127.0.0.1:<4000-4999>.");
const origin = baseUrl;
// The state file stays inside the working directory (run.sh runs in the project copy).
const workingDirectory = process.cwd();
const stateFile = resolve(workingDirectory, stateFileArg);
if (!stateFile.startsWith(workingDirectory + sep)) throw new Error("The state file must be inside the working directory.");
const visitors = ["proof-visitor", "alice", "bob"];
const visitor = visitors[visitors.indexOf(process.env.VISITOR ?? "proof-visitor")];
if (visitor === undefined) throw new Error(`VISITOR must be one of ${visitors.join(", ")}.`);
const cookie = `relkit_visitor=${visitor}; relkit_csrf=proof-csrf`;
const base = { cookie, origin, "x-relkit-csrf": "proof-csrf" };

const identity = (await (
  await fetch(`${origin}/_relkit/v1/client/identity`, { headers: base })
).json()) as { identityScope: string; sessionEpoch: string };
const client: any = createClient({
  baseUrl,
  fetch: (async (input: any, init: any) => { const r = await fetch(input, init); if (r.status >= 500) console.log("HTTP500", input instanceof Request ? input.url : String(input), (await r.clone().text()).slice(0, 300)); return r; }) as typeof fetch,
  headers: {
    ...base,
    "x-relkit-identity-scope": identity.identityScope,
    "x-relkit-session-epoch": identity.sessionEpoch,
  },
});

async function waitFor(agentId: string, threadId: string, status: string) {
  let last: any;
  for (let attempt = 0; attempt < 300; attempt += 1) {
    last = await client["relkit.agent.load"]({ agentId, threadId });
    if (last.thread.status === status) return last;
    if (last.currentRuns?.some((run: any) => run.status === "failed"))
      throw new Error(`${agentId} failed: ${JSON.stringify(last.currentRuns)}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${agentId} did not reach ${status}: ${JSON.stringify(last?.thread?.status)} runs ${JSON.stringify(last?.currentRuns?.map((r: any) => [r.status, r.outcome, r.error]))} last ${JSON.stringify(last?.currentMessages?.at(-1))?.slice(0, 600)}`);
}

const result: Record<string, unknown> = {};
if (phase === "start") {
  for (const c of cases) {
    await client["relkit.agent.run"]({
      agentId: c.agentId,
      threadId: c.threadId,
      operationId: createOperationId(),
      kind: "run",
      payload: c.payload,
    });
    const waiting = await waitFor(c.agentId, c.threadId, "waiting");
    result[c.agentId] = { revision: waiting.waiting.revision, request: waiting.waiting.requests[0]?.value };
    console.log(`waiting ${c.agentId} revision=${waiting.waiting.revision}`);
  }
  await writeFile(stateFile, JSON.stringify(result, null, 2));
} else {
  const stored = JSON.parse(await readFile(stateFile, "utf8")) as Record<string, { revision: string }>;
  for (const c of cases) {
    const loaded = await client["relkit.agent.load"]({ agentId: c.agentId, threadId: c.threadId });
    if (loaded.thread.status !== "waiting" || loaded.waiting?.revision !== stored[c.agentId]!.revision)
      throw new Error(`${c.agentId} is not waiting at the stored revision after the restart: ${JSON.stringify(loaded.thread)}`);
    await client["relkit.agent.run"]({
      agentId: c.agentId,
      threadId: c.threadId,
      operationId: createOperationId(),
      kind: "run",
      resume: true,
      waitingRevision: loaded.waiting.revision,
      payload: c.resume,
    });
    const finished = await waitFor(c.agentId, c.threadId, "idle");
    const runs = finished.currentRuns.map((run: any) => run.status);
    const text = finished.currentMessages.at(-1)?.parts?.[0]?.text;
    if (!String(text).includes(c.expectText))
      throw new Error(`${c.agentId} finished with ${JSON.stringify(text)}; runs ${runs}`);
    console.log(`resumed ${c.agentId} runs=${runs.join(",")} answer=${text}`);
  }
}
process.exit(0);
