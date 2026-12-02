/** Agents, tools and graphs: a run executes, calls its tool, and a graph waits for a reply. */
import { expect, test } from "vitest";
import { createOperationId } from "relkit/realtime";
import { httpClient } from "./rpc.js";
import { eventually, unique } from "./support.js";

test("an agent run calls its tool and answers", async () => {
  const client = await httpClient();
  const threadId = unique("thread");
  await client["relkit.agent.run"]({
    agentId: "assistant.main",
    threadId,
    operationId: createOperationId(),
    kind: "run",
    payload: { message: "Greet Ada" },
  });
  const settled = await eventually(
    () => client["relkit.agent.load"]({ agentId: "assistant.main", threadId }),
    (value: any) => ["succeeded", "failed"].includes(value.currentRuns?.[0]?.status),
  );
  expect(settled.currentRuns[0].status).toBe("succeeded");
  expect(JSON.stringify(settled)).toContain("Greeted Ada.");
});

test("a graph waits for a decision and resumes with it", async () => {
  const client = await httpClient();
  const threadId = unique("review");
  const run = (request: object) =>
    client["relkit.agent.run"]({
      ...{ agentId: "assistant.review", threadId, kind: "run" },
      operationId: createOperationId(),
      ...request,
    });
  const load = () => client["relkit.agent.load"]({ agentId: "assistant.review", threadId });
  await run({ payload: { request: "ship" } });
  const { waiting } = await eventually(load, (value: any) => value.thread.status === "waiting");
  await expect(
    run({ resume: true, waitingRevision: waiting.revision, payload: "yes" }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await run({ resume: true, waitingRevision: waiting.revision, payload: true });
  const settled = await eventually(load, (value: any) => value.thread.status === "idle");
  expect(JSON.stringify(settled)).toContain("ship approved");
});
