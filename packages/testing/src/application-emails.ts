/**
 * Gives a test application `app.emails`: every email it sends goes to an in-memory outbox,
 * whatever entry the application configures, so a test sends nothing over the network.
 */
import { createEmailBindings, type OutboxEmail } from "relkit/emails/runtime";
import type { TestApplicationArtifacts } from "./application-registry.types.js";
import type { TestFakes } from "./fakes.types.js";

/**
 * The emails a test application sent.
 * @experimental Emails are Labs and can change in any release.
 */
export interface TestEmails {
  /** Every email the application sent, in send order, with its status, `scheduledAt` and `provider`. */
  readonly sent: () => Promise<readonly OutboxEmail[]>;
}

/** A test application with no email. */
const NONE: TestEmails = Object.freeze({ sent: async () => [] });

/**
 * Binds every email of the application to one in-memory outbox and registers the clients.
 * @param artifacts - The application's generated graph and template loaders, if any.
 * @param fakes - The test runtime's dependency sources.
 * @returns The application's `emails` member.
 */
export function bindTestEmails(
  artifacts: TestApplicationArtifacts | undefined,
  fakes: TestFakes,
): TestEmails {
  if (artifacts === undefined) return NONE;
  const server = createEmailBindings({
    graph: artifacts.graph as Parameters<typeof createEmailBindings>[0]["graph"],
    templates: (artifacts.emailTemplates ?? {}) as Parameters<
      typeof createEmailBindings
    >[0]["templates"],
    resolveProvider: () => {
      throw new Error("A test application sends every email to the outbox.");
    },
    useOutbox: true,
    ...(typeof process.env.EMAIL_FROM === "string" ? { emailFrom: process.env.EMAIL_FROM } : {}),
  });
  for (const [id, binding] of Object.entries(server.bindings))
    fakes.setClient("emails", id, binding);
  const outbox = server.outbox;
  if (outbox === undefined) return NONE;
  return Object.freeze({ sent: () => outbox.sent() });
}
