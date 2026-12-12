/**
 * `context.emails.<name>` reaches a function, a task and a job's task the same way: each declares
 * the email under `dependencies.emails`, and its handler sends through the client the engine builds.
 */
import { expect, test } from "vitest";
import { buildDependencyClients } from "../../src/engine/dependencies.ts";
import { defineFunction } from "../../src/functions/define-function.ts";
import { defineJob } from "../../src/jobs/define-job.ts";
import { defineTask } from "../../src/jobs/define-task.ts";
import { s } from "../../src/schema/index.ts";
import { entryBinding, input, receipt, recordingProvider } from "./fixtures/clients.ts";

const output = s.object({ id: s.string() });
const dependencies = { emails: { receipt } } as const;
const send = async (_: unknown, context: { emails: { receipt: { send: Function } } }) =>
  (await context.emails.receipt.send({
    to: "ada@example.com",
    from: "shop@example.com",
    input,
  })) as { id: string };

const fn = defineFunction({
  id: "orders.notify",
  input: s.object({}),
  output,
  dependencies,
  handler: send,
});
const task = defineTask({
  id: "orders.notify-task",
  version: "1",
  execution: "retryable",
  input: s.object({}),
  output,
  dependencies,
  handler: send,
});
const job = defineJob({ id: "orders.notify-job", name: "notify", task });

test.each([
  ["function", fn.id, fn],
  ["task", task.id, task],
  ["job", job.id, job.task],
] as const)("a %s handler sends through context.emails", async (_, ownerId, owner) => {
  const { messages, provider } = recordingProvider();
  const emails = buildDependencyClients({
    ownerId,
    dependencies,
    sources: { emails: { [receipt.id]: entryBinding(provider) } },
  }).emails;
  const handler = owner.handler as (value: unknown, context: unknown) => Promise<{ id: string }>;
  expect(await handler({}, { emails })).toEqual({ id: "em_1" });
  expect(messages.map((message) => message.subject)).toEqual(["Receipt ord_1"]);
});
