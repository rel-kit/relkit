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
import type { FcmAudience, FcmFields } from "./message.types.js";

const push = defineProviderCapability("push");
const integration = defineIntegrationReference("fcm");
const connectionContract = defineConnectionContract({
  projectId: { authoredValue: "fallback" },
  clientEmail: { authoredValue: "fallback" },
  privateKey: { sensitive: true, authoredValue: "fallback" },
  appUrl: { required: false },
  timeout: { required: false },
  validateOnly: { required: false },
  groupPrefix: { required: false },
});

/**
 * The variables an entry reads when no option gives them. A service account's JSON file has the
 * values as `project_id`, `client_email` and `private_key`.
 * @example console.log(fcmVariables.projectId.name); // FCM_PROJECT_ID
 * @experimental Notifications are Labs and can change in any release.
 */
export const fcmVariables = {
  projectId: { name: "FCM_PROJECT_ID", type: "string" },
  clientEmail: { name: "FCM_CLIENT_EMAIL", type: "string" },
  privateKey: { name: "FCM_PRIVATE_KEY", type: "secret-string" },
} as const;

/**
 * What the adapter declares: RelKit holds the devices, and FCM can hold groups and other audiences.
 * FCM takes 2,048 bytes for a topic, half of what a device's message may have, and the fields the
 * adapter adds are counted: https://firebase.google.com/docs/cloud-messaging/send/v1-api
 * @example console.log(fcmBehavior.audiences.maxBytes); // 1500
 * @experimental Notifications are Labs and can change in any release.
 */
export const fcmBehavior = {
  targets: "device",
  addresses: ["token", "fid"],
  ownedFields: ["name", "token", "fid", "topic", "condition"],
  audiences: { maxBytes: 1_500 },
  groups: true,
} as const satisfies PushBehavior;

type SecretReference = BindingValueRef<string, string, "secret-string">;
type TextReference = BindingValueRef<string, string, "string">;

/**
 * Options of `fcm()`.
 * @example const options: FcmOptions = { appUrl: "https://shop.example", groupPrefix: "prod_" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmOptions {
  /** The Firebase project's ID; `FCM_PROJECT_ID` when left out. */
  readonly projectId?: string | TextReference;
  /** The service account's address; `FCM_CLIENT_EMAIL` when left out. */
  readonly clientEmail?: string | TextReference;
  /** The service account's private key, as a secret environment binding; `FCM_PRIVATE_KEY` when left
   * out. Line ends written as `\n` work. */
  readonly privateKey?: SecretReference;
  /** The address a notification's relative link belongs to, such as `https://shop.example`. */
  readonly appUrl?: string;
  /** Milliseconds each call to Google may take; 30000 when left out. Google asks for at least
   * 10000. RelKit ends a delivery's call after 30 seconds in any case. */
  readonly timeout?: number;
  /** Lets FCM check each message and deliver none. */
  readonly validateOnly?: boolean;
  /** Written before a group's name to make its topic; `relkit_` when left out, and `""` for none.
   * Set it before the first group: a change moves no subscription. */
  readonly groupPrefix?: string;
}

/**
 * The adapter `fcm()` returns.
 * @example const adapter: FcmAdapter = fcm();
 * @experimental Notifications are Labs and can change in any release.
 */
export type FcmAdapter = ProviderAdapter<
  typeof push,
  "fcm",
  ProviderConnectionValues,
  ProviderBehavior<typeof fcmBehavior>
> &
  PushExtras<FcmFields, FcmAudience>;

/**
 * Sends the pushes of an entry of `providers.push` through Firebase Cloud Messaging, to browsers,
 * Android and iOS. It reads `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY`, each first
 * prefixed with the entry's key (`<KEY>_FCM_PROJECT_ID`) except for the entry `default`, unless
 * options name them. Groups need the role `roles/firebasecloudmessaging.admin` on the service
 * account.
 *
 * @param options - Credentials, the application's address, and how groups are named.
 * @returns The adapter for `defineApp`.
 * @throws TypeError for an unknown or malformed option; RangeError for a `timeout` that is not a
 *   whole number from 1 to 2147483647.
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { fcm } from "@relkit/fcm";
 * export default defineApp({
 *   env: defineEnv({}),
 *   providers: { push: { default: fcm({ appUrl: "https://shop.example" }) } },
 * });
 * ```
 * @category Integrations
 * @experimental Notifications are Labs and can change in any release.
 */
export function fcm(options: FcmOptions = {}): FcmAdapter {
  assertOptions(options);
  return defineProviderAdapter({
    integration,
    capability: push,
    adapterId: "fcm",
    connectionContract,
    connection: Object.fromEntries(
      Object.entries(options).filter(([, value]) => value !== undefined),
    ) as ProviderConnectionValues,
    behavior: definePushBehavior(fcmBehavior),
    variables: fcmVariables,
  }) as FcmAdapter;
}

const PROJECT_ID = /^[a-z0-9][a-z0-9.:-]*$/u;
/** What a topic's name may hold: https://firebase.google.com/docs/cloud-messaging/manage-topic-subscriptions */
const TOPIC_PART = /^[a-zA-Z0-9\-_.~%]{0,100}$/u;

/** The longest a timer waits: a longer one ends at once. */
const MAX_TIMEOUT_MS = 2_147_483_647;

const CHECKS: Readonly<Record<keyof FcmOptions, (value: unknown) => void>> = {
  projectId: (value) =>
    assertText(value, "projectId must be a project ID or a named string binding", PROJECT_ID),
  clientEmail: (value) =>
    assertText(value, "clientEmail must be an address or a named string binding", /^\S+@\S+$/u),
  privateKey: (value) => {
    if (!isBindingValueRef(value) || value.type !== "secret-string" || !value.sensitive)
      throw new TypeError(
        'FCM privateKey must be a secret binding, such as envVar.secret("FCM_PRIVATE_KEY")',
      );
  },
  appUrl: (value) => {
    if (typeof value !== "string" || !/^https?:$/u.test(protocolOf(value)))
      throw new TypeError("FCM appUrl must be an http or https address");
  },
  timeout: (value) => {
    if (!Number.isInteger(value) || (value as number) < 1 || (value as number) > MAX_TIMEOUT_MS)
      throw new RangeError(
        `FCM timeout must be a whole number of milliseconds from 1 to ${MAX_TIMEOUT_MS}`,
      );
  },
  validateOnly: (value) => {
    if (typeof value !== "boolean") throw new TypeError("FCM validateOnly must be true or false");
  },
  groupPrefix: (value) => {
    if (typeof value !== "string" || !TOPIC_PART.test(value))
      throw new TypeError(
        "FCM groupPrefix may hold up to 100 letters, digits and the characters - _ . ~ %",
      );
  },
};

function assertOptions(options: unknown): void {
  if (options === null || typeof options !== "object" || Array.isArray(options))
    throw new TypeError("FCM options must be an object");
  for (const [key, value] of Object.entries(options)) {
    if (!Object.hasOwn(CHECKS, key)) throw new TypeError(`Unknown FCM option "${key}"`);
    if (value !== undefined) CHECKS[key as keyof FcmOptions](value);
  }
}

function assertText(value: unknown, rule: string, form: RegExp): void {
  const valid = isBindingValueRef(value)
    ? value.type === "string" && !value.sensitive
    : typeof value === "string" && form.test(value);
  if (!valid) throw new TypeError(`FCM ${rule}`);
}

function protocolOf(address: string): string {
  return URL.canParse(address) ? new URL(address).protocol : "";
}
