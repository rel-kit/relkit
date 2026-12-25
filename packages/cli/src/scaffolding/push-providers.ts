/**
 * The push adapters `relkit add notification --provider` can add: one row per shipped adapter. The
 * help, the prompt and the error for an unknown value all read this table, so a new adapter is one
 * row.
 */

import type { ProviderEntryRow } from "./render-provider-entry.js";

/**
 * One shipped push adapter.
 * @experimental Notifications are Labs and can change in any release.
 */
export interface PushProviderRow extends ProviderEntryRow {
  /** Whether its browser half signs in with a token, which takes the route of `getPushIdentity`. */
  readonly identity: boolean;
}

/**
 * The shipped push adapters, in the order the help and the prompt list them.
 * @experimental Notifications are Labs and can change in any release.
 */
export const PUSH_PROVIDERS: readonly PushProviderRow[] = Object.freeze([
  {
    value: "fcm",
    package: "@relkit/fcm",
    factory: "fcm",
    variables: ["FCM_PROJECT_ID", "FCM_CLIENT_EMAIL", "FCM_PRIVATE_KEY"],
    identity: false,
  },
  {
    value: "onesignal",
    package: "@relkit/onesignal",
    factory: "onesignal",
    variables: ["ONESIGNAL_APP_ID", "ONESIGNAL_API_KEY", "ONESIGNAL_IDENTITY_KEY"],
    identity: true,
  },
]);

/** The guide for an adapter outside the table, added to `providers` by hand. */
const PUSH_ADAPTER_GUIDE = "https://relkit.dev/docs/integrations/author-a-push-adapter";

/** The prompt answer that keeps notifications in the inbox. */
export const NO_PUSH_PROVIDER = "__none__";

/**
 * Lists the values of `--provider`.
 * @param rows - The table; tests pass their own.
 * @returns The values, in table order.
 * @example pushProviderValues(); // ["fcm", "onesignal"]
 * @experimental Notifications are Labs and can change in any release.
 */
export function pushProviderValues(rows: readonly PushProviderRow[] = PUSH_PROVIDERS): string[] {
  return rows.map((row) => row.value);
}

/**
 * Lists the choices of the interactive adapter prompt: none first, then each row.
 * @param rows - The table; tests pass their own.
 * @returns The prompt options.
 * @example pushProviderChoices()[0]?.label; // "None: the inbox only"
 * @experimental Notifications are Labs and can change in any release.
 */
export function pushProviderChoices(rows: readonly PushProviderRow[] = PUSH_PROVIDERS) {
  return [
    { value: NO_PUSH_PROVIDER, label: "None: the inbox only" },
    ...rows.map((row) => ({ value: row.value, label: row.value, hint: row.package as string })),
  ];
}

/**
 * Finds the row of a `--provider` value.
 * @param value - The value given.
 * @param rows - The table; tests pass their own.
 * @returns The row, or undefined for a value outside the table.
 * @example pushProviderRow("fcm")?.package; // "@relkit/fcm"
 * @experimental Notifications are Labs and can change in any release.
 */
export function pushProviderRow(
  value: string,
  rows: readonly PushProviderRow[] = PUSH_PROVIDERS,
): PushProviderRow | undefined {
  return rows.find((row) => row.value === value);
}

/**
 * The message for a `--provider` value outside the table.
 * @param value - The value given.
 * @param rows - The table; tests pass their own.
 * @returns The message, naming the shipped values and the guide.
 * @example unknownPushProviderMessage("novu");
 * @experimental Notifications are Labs and can change in any release.
 */
export function unknownPushProviderMessage(
  value: string,
  rows: readonly PushProviderRow[] = PUSH_PROVIDERS,
): string {
  return `RelKit ships no push adapter named ${value}. Use --provider with one of: ${pushProviderValues(rows).join(", ")}. To use another adapter, add it to providers.push in relkit.config.ts by hand: ${PUSH_ADAPTER_GUIDE}`;
}
