/**
 * A test application keeps every email in its in-memory outbox, whatever entry the application
 * configures, so an email entry is never started: it gets a stand-in that sends nothing and needs
 * none of the entry's variables.
 */
import type { GraphNode } from "relkit/graph";
import type { TestProviderReplacements } from "./provider-replacements.types.js";

const OUTBOX_ONLY = "A test application sends every email to the outbox, not through an entry.";

/** The stand-in an email entry gets in a test; the outbox serves every email client instead. */
const EMAIL_STAND_IN = Object.freeze({
  send: () => Promise.reject(new Error(OUTBOX_ONLY)),
});

/**
 * Adds a stand-in for every email entry the test supplies no replacement for.
 * @param nodes - Compiled graph nodes.
 * @param replacements - The capability and profile replacements so far.
 * @returns The replacements with every email entry covered.
 */
export function withEmailStandIns(
  nodes: readonly GraphNode[],
  replacements: TestProviderReplacements,
): TestProviderReplacements {
  const entries = nodes.filter(
    (node) => node.kind === "provider" && node.capability === "email",
  ) as readonly { readonly profile: string }[];
  if (entries.length === 0) return replacements;
  const email: Record<string, unknown> = { ...(replacements as Record<string, object>).email };
  for (const { profile } of entries) email[profile] ??= EMAIL_STAND_IN;
  return { ...replacements, email } as TestProviderReplacements;
}
