/**
 * Authoring entry: the descriptor an application puts under `providers.push` in `relkit.config.ts`.
 * It is data only; it opens no connection, makes no request and loads no runtime code, so
 * `relkit check` can read it.
 */
import {
  definePushBehavior,
  type PushBehavior,
  type PushExtras,
} from "relkit/notifications/provider";
import {
  defineConnectionContract,
  defineIntegrationReference,
  defineProviderAdapter,
  defineProviderCapability,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";

const push = defineProviderCapability("push");

/** The integration id, equal to `relkit.integration.id` in package.json. */
export const starterPushIntegration = defineIntegrationReference("push-starter");

/**
 * Who holds the devices, and what the adapter does beyond `send`. Declare only what your provider's
 * API really does: RelKit asks for nothing else, and the conformance suite tests each ability you
 * declare. `targets: "user"` is for a provider that holds the devices of each user itself.
 */
// #region behavior
export const starterPushBehavior = {
  targets: "device",
  addresses: ["token"],
  // A message to a group, and the changes of its members: `sync` in the runtime.
  audiences: { maxBytes: 3_000 },
  groups: true,
  // The fields that say who gets the push. A notification that writes one is refused.
  ownedFields: ["to", "topic"],
} as const satisfies PushBehavior;
// #endregion behavior

/**
 * The provider's own request fields, which a notification sets with `channels.push.provider`. They
 * are laid over the request the adapter builds.
 */
// #region extras
export interface StarterPushFields {
  /** The sound the device plays. */
  readonly sound?: string;
}

/** An audience the provider has itself, for `to: { provider: { topic: "news" } }`. */
export interface StarterPushAudience {
  readonly topic: string;
}
// #endregion extras

/** Settings of one entry. Every variable your adapter reads needs an option here (see the guide). */
export interface StarterPushOptions {
  /** The address a notification's relative link belongs to, such as `https://shop.example`. */
  readonly appUrl?: string;
  /** Written before a group's name at the provider; `relkit_` when left out. */
  readonly groupPrefix?: string;
}

/** The descriptor `starterPush()` returns. */
export type StarterPushAdapter = ProviderAdapter<
  typeof push,
  "starter-memory-push",
  ProviderConnectionValues,
  ProviderBehavior<typeof starterPushBehavior>
> &
  PushExtras<StarterPushFields, StarterPushAudience>;

const connectionContract = defineConnectionContract({
  appUrl: { required: false },
  groupPrefix: { required: false },
});

/**
 * Defines a push entry backed by the starter's in-memory adapter.
 * @param options - The application's address and how groups are named.
 * @returns The provider descriptor.
 * @throws TypeError for an `appUrl` that is not an address.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { starterPush } from "relkit-push-provider-starter";
 * export default defineApp({
 *   env: defineEnv({}),
 *   providers: { push: { default: starterPush({ appUrl: "https://shop.example" }) } },
 * });
 * ```
 */
export function starterPush(options: StarterPushOptions = {}): StarterPushAdapter {
  const { appUrl, groupPrefix } = options;
  if (appUrl !== undefined && !URL.canParse(appUrl))
    throw new TypeError("starterPush appUrl must be an address, such as https://shop.example");
  return defineProviderAdapter({
    integration: starterPushIntegration,
    capability: push,
    adapterId: "starter-memory-push",
    connectionContract,
    connection: {
      ...(appUrl === undefined ? {} : { appUrl }),
      ...(groupPrefix === undefined ? {} : { groupPrefix }),
    },
    behavior: definePushBehavior(starterPushBehavior),
  }) as StarterPushAdapter;
}
