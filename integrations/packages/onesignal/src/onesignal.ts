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
  isBindingValueRef,
  type BindingValueRef,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";
import { APP_ID } from "./app-id.js";
import type { OneSignalAudience, OneSignalFields } from "./message.types.js";

const push = defineProviderCapability("push");
const integration = defineIntegrationReference("onesignal");

/**
 * The variables an entry reads when no option gives them. OneSignal shows the first two under
 * "Keys & IDs", and makes the identity key under "Identity Verification".
 * @example console.log(oneSignalVariables.appId.name); // ONESIGNAL_APP_ID
 * @experimental Notifications are Labs and can change in any release.
 */
export const oneSignalVariables = {
  appId: { name: "ONESIGNAL_APP_ID", type: "string" },
  apiKey: { name: "ONESIGNAL_API_KEY", type: "secret-string" },
  identityKey: { name: "ONESIGNAL_IDENTITY_KEY", type: "secret-string" },
} as const;

/**
 * What the adapter declares: OneSignal holds the devices of a user, and can do all that the
 * contract asks for.
 * @example console.log(oneSignalBehavior.targets); // user
 * @experimental Notifications are Labs and can change in any release.
 */
export const oneSignalBehavior = {
  targets: "user",
  ownedFields: [
    "app_id",
    "target_channel",
    "idempotency_key",
    "include_aliases",
    "include_subscription_ids",
    "included_segments",
    "excluded_segments",
    "filters",
  ],
  audiences: { maxBytes: 3_000, addressFields: ["include_subscription_ids"] },
  groups: true,
  languages: true,
  cancel: true,
  forget: true,
  identity: true,
} as const satisfies PushBehavior;

type SecretReference = BindingValueRef<string, string, "secret-string">;
type TextReference = BindingValueRef<string, string, "string">;

/**
 * Options of `onesignal()`.
 * @example const options: OneSignalOptions = { appUrl: "https://shop.example", groupPrefix: "prod_" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface OneSignalOptions {
  /** The app's ID; `ONESIGNAL_APP_ID` when left out. */
  readonly appId?: string | TextReference;
  /** The app's API key, as a secret environment binding; `ONESIGNAL_API_KEY` when left out. */
  readonly apiKey?: SecretReference;
  /** The private key of OneSignal's identity verification, as a secret environment binding;
   * `ONESIGNAL_IDENTITY_KEY` when left out. `false` signs nothing, and then a browser that names any
   * user gets that user's pushes. */
  readonly identityKey?: SecretReference | false;
  /** The address a notification's relative link belongs to, such as `https://shop.example`. */
  readonly appUrl?: string;
  /** Milliseconds each call to OneSignal may take; 30000 when left out. RelKit ends a delivery's
   * call after 30 seconds in any case. */
  readonly timeout?: number;
  /** Written before a group's name to make its tag; `relkit_` when left out, and `""` for none. Set
   * it before the first group: a change moves no tag. */
  readonly groupPrefix?: string;
}

/**
 * The adapter `onesignal()` returns.
 * @example const adapter: OneSignalAdapter = onesignal();
 * @experimental Notifications are Labs and can change in any release.
 */
export type OneSignalAdapter = ProviderAdapter<
  typeof push,
  "onesignal",
  ProviderConnectionValues,
  ProviderBehavior<typeof oneSignalBehavior>
> &
  PushExtras<OneSignalFields, OneSignalAudience>;

/**
 * Sends the pushes of an entry of `providers.push` through OneSignal, which holds the devices of each
 * user. It reads `ONESIGNAL_APP_ID`, `ONESIGNAL_API_KEY` and `ONESIGNAL_IDENTITY_KEY`, each first
 * prefixed with the entry's key (`<KEY>_ONESIGNAL_APP_ID`) except for the entry `default`, unless
 * options name them.
 *
 * @param options - Credentials, the application's address, and how groups are named.
 * @returns The adapter for `defineApp`.
 * @throws TypeError for an unknown or malformed option; RangeError for a `timeout` that is not a
 *   whole number from 1 to 2147483647.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { onesignal } from "@relkit/onesignal";
 * export default defineApp({
 *   env: defineEnv({}),
 *   providers: { push: { default: onesignal({ appUrl: "https://shop.example" }) } },
 * });
 * ```
 * @category Integrations
 * @experimental Notifications are Labs and can change in any release.
 */
export function onesignal(options: OneSignalOptions = {}): OneSignalAdapter {
  assertOptions(options);
  return defineProviderAdapter({
    integration,
    capability: push,
    adapterId: "onesignal",
    connectionContract: connectionContractOf(options),
    connection: Object.fromEntries(
      Object.entries(options).filter(([, value]) => value !== undefined),
    ) as ProviderConnectionValues,
    behavior: definePushBehavior(oneSignalBehavior),
    variables: oneSignalVariables,
  }) as OneSignalAdapter;
}

/** The graph holds no value of a sensitive field, and `identityKey: false` has to reach the server. */
function connectionContractOf({ identityKey }: OneSignalOptions) {
  return defineConnectionContract({
    appId: { authoredValue: "fallback" },
    apiKey: { sensitive: true, authoredValue: "fallback" },
    identityKey:
      identityKey === false ? { required: false } : { sensitive: true, authoredValue: "fallback" },
    appUrl: { required: false },
    timeout: { required: false },
    groupPrefix: { required: false },
  });
}

/** The longest a timer waits: a longer one ends at once. */
const MAX_TIMEOUT_MS = 2_147_483_647;

const CHECKS: Readonly<Record<keyof OneSignalOptions, (value: unknown) => void>> = {
  appId: (value) => {
    const valid = isBindingValueRef(value)
      ? value.type === "string" && !value.sensitive
      : typeof value === "string" && APP_ID.test(value);
    if (!valid)
      throw new TypeError("OneSignal appId must be the app's UUID or a named string binding");
  },
  apiKey: (value) => assertSecret(value, "apiKey", "ONESIGNAL_API_KEY"),
  identityKey: (value) => {
    if (value !== false) assertSecret(value, "identityKey", "ONESIGNAL_IDENTITY_KEY");
  },
  appUrl: (value) => {
    if (typeof value !== "string" || !/^https?:$/u.test(protocolOf(value)))
      throw new TypeError("OneSignal appUrl must be an http or https address");
  },
  timeout: (value) => {
    if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > MAX_TIMEOUT_MS)
      throw new RangeError(
        `OneSignal timeout must be a whole number of milliseconds from 1 to ${MAX_TIMEOUT_MS}`,
      );
  },
  groupPrefix: (value) => {
    if (typeof value !== "string" || !/^[A-Za-z0-9_]{0,40}$/u.test(value))
      throw new TypeError("OneSignal groupPrefix may hold up to 40 letters, digits and _");
  },
};

function assertOptions(options: unknown): void {
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("OneSignal options must be an object");
  for (const [key, value] of Object.entries(options)) {
    if (!Object.hasOwn(CHECKS, key)) throw new TypeError(`Unknown OneSignal option "${key}"`);
    if (value !== undefined) CHECKS[key as keyof OneSignalOptions](value);
  }
}

function assertSecret(value: unknown, option: string, variable: string): void {
  if (!isBindingValueRef(value) || value.type !== "secret-string" || !value.sensitive)
    throw new TypeError(
      `OneSignal ${option} must be a secret binding, such as envVar.secret("${variable}")`,
    );
}

function protocolOf(address: string): string {
  return URL.canParse(address) ? new URL(address).protocol : "";
}
