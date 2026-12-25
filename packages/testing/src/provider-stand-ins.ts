/**
 * A test application sends nothing to a person: it keeps every email in its in-memory outbox and
 * runs no push worker, whatever entry the application configures. So an email or push entry is
 * never started. It gets a stand-in that needs none of the entry's variables.
 */
import type { GraphNode } from "relkit/graph";
import type { TestProviderReplacements } from "./provider-replacements.types.js";

const refusing = (reason: string) =>
  Object.freeze({ send: () => Promise.reject(new Error(reason)) });

/** The stand-in an entry gets in a test, by capability. */
const STAND_INS: Readonly<Record<string, object>> = {
  email: refusing("A test application sends every email to the outbox, not through an entry."),
  push: refusing("A test application sends no push through an entry."),
};

/**
 * Tells whether the entries of a capability get a stand-in in every test application.
 * @param capability - A provider capability.
 * @returns True for `email` and `push`.
 */
export function hasStandIn(capability: string): boolean {
  return Object.hasOwn(STAND_INS, capability);
}

/**
 * Tells a stand-in from a provider the test gave.
 * @param value - The started value of an entry.
 * @returns True for a stand-in.
 */
export function isStandIn(value: unknown): boolean {
  return Object.values(STAND_INS).some((standIn) => standIn === value);
}

/**
 * Adds a stand-in for every email and push entry the test supplies no replacement for.
 * @param nodes - Compiled graph nodes.
 * @param replacements - The capability and profile replacements so far.
 * @returns The replacements with every such entry covered.
 */
export function withStandIns(
  nodes: readonly GraphNode[],
  replacements: TestProviderReplacements,
): TestProviderReplacements {
  const result: Record<string, Record<string, unknown>> = { ...replacements };
  for (const node of nodes) {
    if (node.kind !== "provider" || !hasStandIn(node.capability)) continue;
    const { capability, profile } = node;
    result[capability] = { [profile]: STAND_INS[capability], ...result[capability] };
  }
  return result as TestProviderReplacements;
}
