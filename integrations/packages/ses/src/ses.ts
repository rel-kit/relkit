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
const integration = defineIntegrationReference("ses");
const connectionContract = defineConnectionContract({
  region: { authoredValue: "fallback" },
  accessKeyId: { sensitive: true, authoredValue: "fallback" },
  secretAccessKey: { sensitive: true, authoredValue: "fallback" },
  sessionToken: { required: false, sensitive: true, authoredValue: "fallback" },
  from: { required: false },
  timeout: { required: false },
  configurationSet: { required: false },
});
const optionKeys = new Set(["region", "credentials", "from", "timeout", "configurationSet"]);
const credentialKeys = new Set(["accessKeyId", "secretAccessKey", "sessionToken"]);

/**
 * The variables an entry reads when no option gives them.
 * @experimental Emails are Labs and can change in any release.
 */
export const sesVariables = {
  region: { name: "SES_REGION", type: "string" },
  accessKeyId: { name: "SES_ACCESS_KEY_ID", type: "secret-string" },
  secretAccessKey: { name: "SES_SECRET_ACCESS_KEY", type: "secret-string" },
} as const;

/**
 * Amazon SES declares nothing beyond `send` (design D24).
 * @experimental Emails are Labs and can change in any release.
 */
export const sesCapabilities = {} as const;

type SecretReference = BindingValueRef<string, string, "secret-string">;
type TextReference = BindingValueRef<string, string, "string">;

/**
 * Credentials of `ses()`, each a secret environment binding.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SesCredentialsOptions {
  readonly accessKeyId: SecretReference;
  readonly secretAccessKey: SecretReference;
  /** Sent and signed as `X-Amz-Security-Token`. */
  readonly sessionToken?: SecretReference;
}

/**
 * Options of `ses()`.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SesOptions {
  /** The AWS region, such as `eu-west-1`; `SES_REGION` when left out. */
  readonly region?: string | TextReference;
  /** `SES_ACCESS_KEY_ID` and `SES_SECRET_ACCESS_KEY` when left out; the AWS credential chain is not read. */
  readonly credentials?: SesCredentialsOptions;
  /** The default sender for every email of this entry. */
  readonly from?: string;
  /** Milliseconds each SES call may take; 30000 when left out. */
  readonly timeout?: number;
  /** The configuration set of every send, unless a send names its own. */
  readonly configurationSet?: string;
}

/**
 * What `send` takes under `provider` for an email of an `ses()` entry.
 * @experimental Emails are Labs and can change in any release.
 */
export interface SesExtras {
  /** Sent as `ConfigurationSetName`. */
  readonly configurationSet?: string;
}

/**
 * The adapter `ses()` returns.
 * @experimental Emails are Labs and can change in any release.
 */
export type SesAdapter = ProviderAdapter<
  typeof email,
  "ses",
  ProviderConnectionValues,
  ProviderBehavior<EmailBehaviorValue<typeof sesCapabilities>>
> &
  EmailExtras<SesExtras>;

/**
 * Sends the emails of an entry of `providers` through Amazon SES API v2, with requests the adapter
 * signs itself. It reads `SES_REGION`, `SES_ACCESS_KEY_ID` and `SES_SECRET_ACCESS_KEY`, each first
 * prefixed with the entry's key (`<KEY>_SES_REGION`) except for the entry `default`, unless options
 * name them, and never the AWS credential chain.
 *
 * @example
 * ```ts
 * import { defineApp, defineEnv } from "relkit/config";
 * import { ses } from "@relkit/ses";
 * export default defineApp({ env: defineEnv({}), providers: { email: { default: ses({ region: "eu-west-1" }) } } });
 * ```
 * @category Integrations
 * @experimental Emails are Labs and can change in any release.
 */
export function ses(options: SesOptions = {}): SesAdapter {
  assertOptions(options);
  const credentials = options.credentials;
  return defineProviderAdapter({
    integration,
    capability: email,
    adapterId: "ses",
    connectionContract,
    connection: {
      ...(options.region === undefined ? {} : { region: options.region }),
      ...(credentials === undefined
        ? {}
        : {
            accessKeyId: credentials.accessKeyId,
            secretAccessKey: credentials.secretAccessKey,
            ...(credentials.sessionToken === undefined
              ? {}
              : { sessionToken: credentials.sessionToken }),
          }),
      ...(options.from === undefined ? {} : { from: options.from }),
      ...(options.timeout === undefined ? {} : { timeout: options.timeout }),
      ...(options.configurationSet === undefined
        ? {}
        : { configurationSet: options.configurationSet }),
    },
    behavior: defineEmailBehavior(sesCapabilities),
    variables: sesVariables,
  }) as SesAdapter;
}

function assertOptions(options: SesOptions): void {
  const value: unknown = options;
  if (value === null || typeof value !== "object" || Array.isArray(value))
    throw new TypeError("SES options must be an object");
  for (const key of Object.keys(options))
    if (!optionKeys.has(key)) throw new TypeError(`Unknown SES option "${key}"`);
  const region = options.region;
  if (region !== undefined) {
    if (isBindingValueRef(region)) {
      if (region.type !== "string" || region.sensitive)
        throw new TypeError("SES region must be a region name or a named string binding");
    } else if (typeof region !== "string" || !/^[a-z]{2}(-[a-z]+)+-\d+$/u.test(region))
      throw new TypeError("SES region must be a region name, such as eu-west-1");
  }
  const credentials = options.credentials;
  if (credentials !== undefined) {
    if (credentials === null || typeof credentials !== "object")
      throw new TypeError("SES credentials must be an object of secret bindings");
    for (const key of Object.keys(credentials))
      if (!credentialKeys.has(key)) throw new TypeError(`Unknown SES credentials field "${key}"`);
    for (const key of credentialKeys) {
      const field = (credentials as unknown as Record<string, unknown>)[key];
      if (field === undefined && key === "sessionToken") continue;
      if (!isSecret(field))
        throw new TypeError(
          `SES credentials.${key} must be a secret binding, such as envVar.secret("SES_${key === "accessKeyId" ? "ACCESS_KEY_ID" : key === "secretAccessKey" ? "SECRET_ACCESS_KEY" : "SESSION_TOKEN"}")`,
        );
    }
  }
  if (
    options.from !== undefined &&
    (typeof options.from !== "string" || options.from.trim() === "")
  )
    throw new TypeError("SES from must be a non-empty sender");
  const timeout = options.timeout;
  if (timeout !== undefined && (!Number.isSafeInteger(timeout) || timeout < 1))
    throw new RangeError("SES timeout must be a positive whole number of milliseconds");
  const set = options.configurationSet;
  if (set !== undefined && (typeof set !== "string" || set.trim() === ""))
    throw new TypeError("SES configurationSet must be a non-empty name");
}

function isSecret(value: unknown): boolean {
  return isBindingValueRef(value) && value.type === "secret-string" && value.sensitive === true;
}
