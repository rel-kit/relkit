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
  isBindingValueRef,
  type BindingValueRef,
  type ProviderAdapter,
  type ProviderBehavior,
  type ProviderConnectionValues,
} from "relkit/provider";

const email = defineProviderCapability("email");
const integration = defineIntegrationReference("usesend");
/**
 * The hosted service; a self-hosted instance sets `url`.
 * @experimental Emails are Labs and can change in any release.
 */
export const USESEND_HOSTED_URL = "https://app.usesend.com";
const connectionContract = defineConnectionContract({
  apiKey: { sensitive: true, authoredValue: "fallback" },
  url: { required: false, authoredValue: "fallback", default: USESEND_HOSTED_URL },
  from: { required: false },
  timeout: { required: false },
});
const optionKeys = new Set(["apiKey", "url", "from", "timeout"]);

/**
 * The variables an entry reads when no option gives them.
 * @experimental Emails are Labs and can change in any release.
 */
export const usesendVariables = {
  apiKey: { name: "USESEND_API_KEY", type: "secret-string" },
  url: { name: "USESEND_URL", type: "url" },
} as const;

/**
 * What useSend does beyond `send` (design D24). It has no field for `tags`.
 * @experimental Emails are Labs and can change in any release.
 */
export const usesendCapabilities = {
  schedule: true,
  update: true,
  cancel: true,
  status: true,
  idempotency: true,
  batch: { max: 100, attachments: true, schedule: true },
} as const;

type SecretReference = BindingValueRef<string, string, "secret-string">;
type UrlReference = BindingValueRef<string, URL, "url"> | BindingValueRef<string, string, "string">;

/**
 * Options of `usesend()`.
 * @experimental Emails are Labs and can change in any release.
 */
export interface UsesendOptions {
  /** The API key, as a secret environment binding; `USESEND_API_KEY` when left out. */
  readonly apiKey?: SecretReference;
  /** A self-hosted instance, such as `https://mail.acme.dev`; `USESEND_URL`, else the hosted service. */
  readonly url?: string | URL | UrlReference;
  /** The default sender for every email of this entry. */
  readonly from?: string;
  /** Milliseconds each useSend call may take; 30000 when left out. */
  readonly timeout?: number;
}

/**
 * The adapter `usesend()` returns.
 * @experimental Emails are Labs and can change in any release.
 */
export type UsesendAdapter = ProviderAdapter<
  typeof email,
  "usesend",
  ProviderConnectionValues,
  ProviderBehavior<EmailBehaviorValue<typeof usesendCapabilities>>
> &
  EmailExtras<never>;

/**
 * Sends the emails of an entry of `providers` through useSend, hosted or self-hosted. It reads
 * `USESEND_API_KEY`, and `USESEND_URL` for a self-hosted instance, each first prefixed with the
 * entry's key (`<KEY>_USESEND_API_KEY`) except for the entry `default`, unless options name them.
 *
 * @example
 * ```ts
 * import { defineApp, defineEnv, envVar } from "relkit/config";
 * import { usesend } from "@relkit/usesend";
 * export default defineApp({
 *   env: defineEnv({}),
 *   providers: { email: { default: usesend({ url: envVar.url("MAIL_URL") }) } },
 * });
 * ```
 * @category Integrations
 * @experimental Emails are Labs and can change in any release.
 */
export function usesend(options: UsesendOptions = {}): UsesendAdapter {
  assertOptions(options);
  const url = options.url instanceof URL ? options.url.toString() : options.url;
  return defineProviderAdapter({
    integration,
    capability: email,
    adapterId: "usesend",
    connectionContract,
    connection: {
      ...(options.apiKey === undefined ? {} : { apiKey: options.apiKey }),
      ...(url === undefined ? {} : { url }),
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(options.timeout === undefined ? {} : { timeout: options.timeout }),
    },
    behavior: defineEmailBehavior(usesendCapabilities),
    variables: usesendVariables,
  }) as UsesendAdapter;
}

function assertOptions(options: UsesendOptions): void {
  const value: unknown = options;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("useSend options must be an object");
  for (const key of Object.keys(options))
    if (!optionKeys.has(key)) throw new TypeError(`Unknown useSend option "${key}"`);
  const key = options.apiKey;
  if (
    key !== undefined &&
    (!isBindingValueRef(key) || key.type !== "secret-string" || !key.sensitive)
  )
    throw new TypeError(
      'useSend apiKey must be a secret binding, such as envVar.secret("USESEND_API_KEY")',
    );
  const url = options.url;
  if (url !== undefined) {
    if (isBindingValueRef(url)) {
      if ((url.type !== "url" && url.type !== "string") || url.sensitive)
        throw new TypeError("useSend url must be an HTTP URL or a named URL binding");
    } else {
      const parsed = url instanceof URL ? url : new URL(String(url));
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:")
        throw new TypeError("useSend url must use http or https");
    }
  }
  if (
    options.from !== undefined &&
    (typeof options.from !== "string" || options.from.trim() === "")
  )
    throw new TypeError("useSend from must be a non-empty sender");
  const timeout = options.timeout;
  if (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout < 1))
    throw new RangeError("useSend timeout must be a positive whole number of milliseconds");
}
