/**
 * The push conformance suite: what every push adapter does with a message, a target and each answer
 * of its provider, and what each optional operation does when the adapter declares it.
 */
import { conformanceHarness } from "./conformance.js";
import type { ConformanceHarness } from "./conformance.types.js";
import { checkAbort } from "./push-conformance-abort.js";
import { expectThat } from "./push-conformance-kit.js";
import { operationChecks } from "./push-conformance-operations.js";
import { checkPrivateValues } from "./push-conformance-privacy.js";
import { sendChecks } from "./push-conformance-send.js";
import type { PushConformanceCaseId, PushConformanceOptions } from "./push-conformance.types.js";

export type * from "./push-conformance.types.js";

/**
 * The cases, in run order, with what each one checks.
 * @example PUSH_CONFORMANCE_CASES.map(({ id }) => id);
 * @experimental Notifications are Labs and can change in any release.
 */
export const PUSH_CONFORMANCE_CASES = Object.freeze([
  {
    id: "declared-matches-implemented",
    description: "each declared operation is implemented, and only those",
  },
  { id: "message", description: "send delivers the text, link, picture, data, key and lifetime" },
  { id: "title-alone", description: "a message with a title alone gets no made-up field" },
  { id: "device-token", description: "send reaches a registration token" },
  { id: "device-fid", description: "send reaches a Firebase installation ID" },
  { id: "user", description: "send reaches a user whose devices the provider holds" },
  { id: "message-id", description: "send returns the provider's ID of the message" },
  { id: "gone", description: "a dead address is gone" },
  { id: "busy", description: "a busy provider is retry, after the time it asked for" },
  { id: "message-refused", description: "a bad message is refused for the message" },
  { id: "connection-refused", description: "refused credentials are refused for the connection" },
  { id: "unreachable", description: "a call without an answer is made again" },
  { id: "abort", description: "an aborted call makes no request, or ends the one under way" },
  { id: "idempotency-key", description: "every attempt carries the delivery's idempotency key" },
  { id: "private-values", description: "no reason, error or log holds a key, a receiver or text" },
  { id: "audience", description: "an audience of the provider's own arrives as written" },
  { id: "group-audience", description: "a send to a group uses the name its members joined" },
  { id: "languages", description: "one message carries the text of every language" },
  { id: "join", description: "sync adds a member to a group" },
  { id: "leave", description: "sync removes a member from a group" },
  { id: "group-names", description: "two groups never share a name at the provider" },
  { id: "repeated-change", description: "a change made twice is accepted twice" },
  { id: "forget", description: "sync removes a user from the provider" },
  { id: "cancel", description: "cancel stops a message by the ID that send returned" },
  { id: "identify", description: "identify signs a token for one user that is still valid" },
] as const satisfies readonly { id: PushConformanceCaseId; description: string }[]);

/**
 * Builds the push suite for one adapter. The test answers for the provider with a stub, so no
 * account is needed. Run it with `runConformance` and `assertConformance`.
 * @param options - The adapter, what it declares, and the stub's answers and decoded requests.
 * @returns The harness; a case for what the adapter does not declare is skipped.
 * @throws TypeError for an empty value in `secrets`.
 * @example
 * ```ts
 * import { assertConformance, runConformance } from "@relkit/testing/conformance";
 * import {
 *   createPushConformanceHarness,
 *   type PushConformanceOptions,
 * } from "@relkit/testing/push-conformance";
 *
 * // An adapter's test calls this with its provider and its stub.
 * export async function checkAdapter(options: PushConformanceOptions) {
 *   assertConformance(await runConformance(createPushConformanceHarness(options)));
 * }
 * ```
 * @experimental Notifications are Labs and can change in any release.
 */
export function createPushConformanceHarness(
  options: PushConformanceOptions,
): ConformanceHarness<PushConformanceCaseId> {
  if (options.secrets.some((secret) => secret.trim() === ""))
    throw new TypeError(
      "The push conformance option secrets has an empty value, which every text holds; give each key the adapter is created with",
    );
  return conformanceHarness("push", PUSH_CONFORMANCE_CASES, {
    "declared-matches-implemented": () => checkDeclared(options),
    ...sendChecks(options),
    abort: () => checkAbort(options),
    "private-values": () => checkPrivateValues(options),
    ...operationChecks(options),
  });
}

async function checkDeclared({ create, behavior }: PushConformanceOptions): Promise<void> {
  const adapter = await create();
  const operations = [
    ["sync", behavior.groups === true || behavior.forget === true, "groups: true or forget: true"],
    ["cancel", behavior.cancel === true, "cancel: true"],
    ["identify", behavior.identity === true, "identity: true"],
  ] as const;
  for (const [operation, declared, ability] of operations) {
    const implemented = typeof adapter[operation] === "function";
    expectThat(
      implemented || !declared,
      `The adapter declares ${ability} and has no operation ${operation}`,
      "every declared operation to be written",
    );
    expectThat(
      declared || !implemented,
      `The adapter has the operation ${operation} and does not declare ${ability}`,
      "each optional operation to be declared, since RelKit calls no other",
    );
  }
}
