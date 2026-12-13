/**
 * Authoring entry: the descriptor an application puts under `providers` in `relkit.config.ts`. It
 * is data only; it opens no connection, makes no request and loads no runtime code, so
 * `relkit check` can read it.
 */
import {
  defineEmailBehavior,
  type EmailBehaviorValue,
  type EmailExtras,
} from "relkit/emails/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";

const email = defineProviderCapability("email");

/** The integration id, equal to `relkit.integration.id` in package.json. */
export const starterEmailIntegration = defineIntegrationReference("email-starter");

/**
 * What the adapter does beyond `send`. Declare only what your provider's API really does: the
 * client of every email that selects this entry is typed by it, and the conformance suite tests
 * each operation you declare.
 */
// #region capabilities
export const starterEmailCapabilities = {
  schedule: true,
  update: true,
  cancel: true,
  status: true,
  idempotency: true,
  batch: { max: 100, attachments: true, schedule: true },
} as const;
// #endregion capabilities

/**
 * The adapter's own options of `send`, passed as `provider: { … }` and handed to the adapter
 * untouched. Name here what only your provider has, such as a message stream or an IP pool.
 */
// #region extras
export interface StarterEmailExtras {
  /** The stream the email goes out on. */
  readonly stream?: string;
}
// #endregion extras

/** Settings of one entry. Every variable your adapter reads needs an option here (see the guide). */
export interface StarterEmailOptions {
  /** The default sender for every email of this entry, such as `"Acme <hello@acme.dev>"`. */
  readonly from?: string;
  /** Milliseconds each call may take; 30000 when left out. */
  readonly timeout?: number;
}

/** The descriptor `starterEmail()` returns. */
export type StarterEmailAdapter = ProviderAdapter<
  typeof email,
  "starter-memory-email",
  ProviderConnectionValues,
  ProviderBehavior<EmailBehaviorValue<typeof starterEmailCapabilities>>
> &
  EmailExtras<StarterEmailExtras>;

const connectionContract = defineConnectionContract({
  from: { required: false },
  timeout: { required: false },
});

/**
 * Defines an email entry backed by the starter's in-memory adapter.
 * @param options - The default sender and the timeout.
 * @returns The provider descriptor.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { starterEmail } from "relkit-email-provider-starter";
 * export default defineApp({ env: defineEnv({}), providers: { email: starterEmail() } });
 * ```
 */
export function starterEmail(options: StarterEmailOptions = {}): StarterEmailAdapter {
  if (options.from !== undefined && options.from.trim() === "")
    throw new TypeError("starterEmail from must be a non-empty sender");
  const timeout = options.timeout;
  if (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout < 1))
    throw new RangeError("starterEmail timeout must be a positive whole number of milliseconds");
  return defineProviderAdapter({
    integration: starterEmailIntegration,
    capability: email,
    adapterId: "starter-memory-email",
    connectionContract,
    connection: {
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(timeout === undefined ? {} : { timeout }),
    },
    behavior: defineEmailBehavior(starterEmailCapabilities),
  }) as StarterEmailAdapter;
}
