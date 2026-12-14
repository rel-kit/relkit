import { defineEmailBehavior, type EmailExtras } from "relkit/emails/provider";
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
import type { EmailBehaviorValue } from "relkit/emails/provider";

const email = defineProviderCapability("email");
const integration = defineIntegrationReference("resend");
// #region variables
const connectionContract = defineConnectionContract({
  apiKey: { sensitive: true, authoredValue: "fallback" },
  from: { required: false },
  timeout: { required: false },
});
const optionKeys = new Set(["apiKey", "from", "timeout"]);

/**
 * The variable an entry reads for the API key when no option gives it.
 * @experimental Emails are Labs and can change in any release.
 */
export const resendVariables = {
  apiKey: { name: "RESEND_API_KEY", type: "secret-string" },
} as const;
// #endregion variables

/**
 * What Resend does beyond `send`, as its pages state them (design D24).
 * @experimental Emails are Labs and can change in any release.
 */
export const resendCapabilities = {
  schedule: true,
  update: true,
  cancel: true,
  status: true,
  idempotency: true,
  batch: { max: 100, attachments: false, schedule: true },
} as const;

type SecretReference = BindingValueRef<string, string, "secret-string">;

/**
 * Options of `resend()`.
 * @experimental Emails are Labs and can change in any release.
 */
export interface ResendOptions {
  /** The API key, as a secret environment binding; `RESEND_API_KEY` when left out. */
  readonly apiKey?: SecretReference;
  /** The default sender for every email of this entry, such as `"Acme <hello@acme.dev>"`. */
  readonly from?: string;
  /** Milliseconds each Resend call may take; 30000 when left out. */
  readonly timeout?: number;
}

/**
 * The adapter `resend()` returns.
 * @experimental Emails are Labs and can change in any release.
 */
export type ResendAdapter = ProviderAdapter<
  typeof email,
  "resend",
  ProviderConnectionValues,
  ProviderBehavior<EmailBehaviorValue<typeof resendCapabilities>>
> &
  EmailExtras<never>;

/**
 * Sends the emails of an entry of `providers` through Resend. It reads `<KEY>_RESEND_API_KEY`,
 * then `RESEND_API_KEY`, `<KEY>` being the entry's key; the entry `default` reads
 * `RESEND_API_KEY` only. `apiKey` names another variable instead.
 *
 * @example
 * ```ts
 * import { defineApp, defineEnv, envVar } from "relkit/config";
 * import { resend } from "@relkit/resend";
 * export default defineApp({
 *   env: defineEnv({}),
 *   providers: {
 *     email: {
 *       default: resend({ from: "Acme <hello@acme.dev>" }),
 *       news: resend({ apiKey: envVar.secret("NEWS_KEY") }),
 *     },
 *   },
 * });
 * ```
 * @category Integrations
 * @experimental Emails are Labs and can change in any release.
 */
export function resend(options: ResendOptions = {}): ResendAdapter {
  assertOptions(options);
  return defineProviderAdapter({
    integration,
    capability: email,
    adapterId: "resend",
    connectionContract,
    connection: {
      ...(options.apiKey === undefined ? {} : { apiKey: options.apiKey }),
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(options.timeout === undefined ? {} : { timeout: options.timeout }),
    },
    behavior: defineEmailBehavior(resendCapabilities),
    variables: resendVariables,
  }) as ResendAdapter;
}

function assertOptions(options: ResendOptions): void {
  const value: unknown = options;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("Resend options must be an object");
  for (const key of Object.keys(options))
    if (!optionKeys.has(key)) throw new TypeError(`Unknown Resend option "${key}"`);
  const key = options.apiKey;
  if (
    key !== undefined &&
    (!isBindingValueRef(key) || key.type !== "secret-string" || !key.sensitive)
  )
    throw new TypeError(
      'Resend apiKey must be a secret binding, such as envVar.secret("RESEND_API_KEY")',
    );
  if (
    options.from !== undefined &&
    (typeof options.from !== "string" || options.from.trim() === "")
  )
    throw new TypeError('Resend from must be a non-empty sender, such as "Acme <hello@acme.dev>"');
  const timeout = options.timeout;
  if (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout < 1))
    throw new RangeError("Resend timeout must be a positive whole number of milliseconds");
}
