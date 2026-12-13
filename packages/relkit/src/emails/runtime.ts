/**
 * What a RelKit server needs to run emails, published as `relkit/emails/runtime`: the client of
 * one email over its binding, and the engine loader. Applications use `context.emails` instead.
 */
export { createEmailClient } from "./client.js";
export { EMAIL_TIMEOUT_MS } from "./client-call.js";
export { OUTBOX_PLACEHOLDER_SENDER } from "./client-message.js";
export { ensureEmailEngine, loadEmailEngine } from "./engine.js";
export { EmailEngineMissingError } from "./runtime-errors.js";
export { renderEmail } from "./client-render.js";
export type * from "./client.types.js";
export { createEmailBindings } from "./server-bindings.js";
export type { EmailServerBindings, EmailServerOptions } from "./server-bindings.js";
export {
  createLocalEmailOutbox,
  memoryOutboxStore,
  type LocalEmailOutbox,
  type OutboxEmail,
} from "../providers-local/emails/outbox.js";
export type { OutboxStore } from "../providers-local/emails/outbox.types.js";
