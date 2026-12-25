/**
 * Joins the signed identity of the push entries (Labs, design D25) to a starting server. An adapter
 * that declares an identity has the connection field `identityKey`; `false` there turns it off.
 */
import { Data, Effect } from "effect";
import { uuidv7 } from "../database/held-sends.js";
import { pushEntriesOf, type ConfiguredPushEntry } from "../notifications/configured-push.js";
import type { PushIdentity, PushProvider } from "../notifications/provider.types.js";
import { bindIdentitySigners, type SignIdentity } from "../notifications/push-identity.js";
import { builtInAmong } from "../services/import-env.js";
import { enginePromise, runEnginePromise } from "./engine-runtime.js";
import type { NotificationsWorkerHost } from "./notifications-worker.js";
import { resolveProviderBindingConfiguration } from "./provider-binding-resolution.js";

/** How long an adapter may take to sign, which may load a key first. */
const SIGN_TIMEOUT_MS = 10_000;

/** An adapter gave no identity. What it threw may quote its key, so nothing of it is carried. */
class IdentityNotSigned extends Data.TaggedError("IdentityNotSigned")<{
  readonly message: string;
}> {}

/** What a server gives to bind the identity of its push entries.
 * @example const options: Pick<PushIdentityHost, "entries"> = { entries: ["default"] };
 * @experimental Notifications are Labs and can change in any release.
 */
export type PushIdentityHost = Pick<
  NotificationsWorkerHost,
  "descriptors" | "registry" | "values" | "entries"
>;

/**
 * Gives the notifications service what signs the identity of its user, for each started entry.
 * @param host - The bound descriptors, the started providers and the entries a notification uses.
 * @returns A line for the log for each entry whose identity is turned off.
 * @throws A coded error when an entry's connection cannot be resolved.
 * @example for (const line of bindPushIdentity(host)) console.warn(line);
 * @experimental Notifications are Labs and can change in any release.
 */
export function bindPushIdentity({
  descriptors,
  registry,
  values,
  entries,
}: PushIdentityHost): readonly string[] {
  const state = builtInAmong(descriptors);
  if (state === undefined) return [];

  const signers = new Map<string, SignIdentity>();
  const turnedOff: string[] = [];
  for (const entry of pushEntriesOf(state.settings)) {
    if (!entries.includes(entry.key) || entry.behavior.identity !== true) continue;
    const { binding, value } = registry.resolve("push", entry.key);
    const { identityKey } = resolveProviderBindingConfiguration(binding, { values }).connection;
    if (identityKey === false) turnedOff.push(turnedOffLine(entry));
    else
      signers.set(entry.key, (userId) =>
        runEnginePromise(signedIdentity(entry.key, value as PushProvider, userId)),
      );
  }
  bindIdentitySigners(state.settings, signers);
  return turnedOff;
}

/**
 * Asks an adapter for the identity of a user. One that ignores its signal is left behind when its
 * time has passed, for a request waits for it.
 * @param entry - The key of the push entry.
 * @param provider - Its adapter.
 * @param userId - The signed-in user.
 * @returns The identity; it fails with an error that names the entry and quotes nothing.
 * @example const identity = yield* signedIdentity("users", provider, "user_1");
 * @experimental Notifications are Labs and can change in any release.
 */
export const signedIdentity = Effect.fn("PushIdentity.sign")(function* (
  entry: string,
  provider: PushProvider,
  userId: string,
) {
  const failed = (what: string) =>
    new IdentityNotSigned({
      message: `providers.push.${entry} could not sign the identity of a user: its adapter ${what}. Check the entry's identity key.`,
    });
  const idempotencyKey = yield* Effect.sync(uuidv7);
  return yield* enginePromise(async (signal) =>
    checked(await provider.identify!(userId, { signal, entry, idempotencyKey })),
  ).pipe(
    Effect.mapError((cause) => failed(`threw ${cause instanceof Error ? cause.name : "a value"}`)),
    Effect.timeoutOrElse({
      duration: SIGN_TIMEOUT_MS,
      orElse: () => Effect.fail(failed(`gave no answer within ${SIGN_TIMEOUT_MS / 1_000} seconds`)),
    }),
  );
});

/** An empty token would sign the browser in without a proof. */
function checked({ token, expiresAt }: PushIdentity): PushIdentity {
  if (typeof token !== "string" || token === "" || Number.isNaN(expiresAt.getTime()))
    throw new TypeError("identify must return a token and when it expires.");
  return { token, expiresAt };
}

function turnedOffLine({ key }: ConfiguredPushEntry): string {
  return `RELKIT_NOTIFICATION_IDENTITY: providers.push.${key} has identityKey: false, so a browser that names any user of the application gets that user's pushes. Set the entry's identity key, remove identityKey: false, and turn the check on at the provider.`;
}
