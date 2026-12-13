/** Functions, tasks and the task a job runs reach a declared email as `context.emails.<name>`;
 * an email the handler does not declare is a type error. */
import { defineFunction } from "relkit/functions";
import { defineJob, defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { receipt } from "./descriptors.js";
import "./registry.js";

const value = { customerName: "Ada", orderId: "ord_1" };

export const notify = defineFunction({
  id: "orders.notify",
  input: s.object({}),
  output: s.object({ id: s.string() }),
  dependencies: { emails: { receipt } },
  handler: async (_input, context) => {
    const sent = await context.emails.receipt.send({ to: "ada@example.com", input: value });
    // @ts-expect-error an email the function does not declare under dependencies.emails
    await context.emails.welcome.send({ to: "ada@example.com", input: value });
    return { id: sent.id };
  },
});

export const silent = defineFunction({
  id: "orders.silent",
  input: s.object({}),
  output: s.object({}),
  handler: async (_input, context) => {
    // @ts-expect-error a function with no dependencies.emails has no email client
    await context.emails.receipt.send({ to: "ada@example.com", input: value });
    return {};
  },
});

const notifyTask = defineTask({
  id: "orders.notify-task",
  version: "1",
  input: s.object({}),
  output: s.string(),
  execution: "retryable",
  dependencies: { emails: { receipt } },
  handler: async (_input, context) => {
    const { html } = await context.emails.receipt.render(value);
    // @ts-expect-error an email the task does not declare
    context.emails.other;
    return html;
  },
});

export const notifyJob = defineJob({ name: "notifyJob", task: notifyTask });
