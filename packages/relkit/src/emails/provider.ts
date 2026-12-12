/**
 * The contract every email adapter implements, published as `relkit/emails/provider`. It loads
 * no module of the email engine, so an adapter's runtime stays free of React.
 */
import type { JsonValue } from "../contracts/index.js";
import { defineProviderBehavior, type ProviderBehavior } from "../provider/index.js";
import type { EmailCapabilities } from "./provider.types.js";

export type * from "./provider.types.js";
export type * from "./email-entries.types.js";

/** The error an adapter throws when its provider answers with an error, so RelKit can map it to
 * the declared errors with the provider's status.
 * @example throw new EmailProviderError("Resend refused the email", { status: 422 });
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailProviderError extends Error {
  override readonly name = "EmailProviderError";
  /** The HTTP status the provider answered with. */
  readonly status: number;
  /** The provider's own error code, when it gives one. */
  readonly providerCode: string | undefined;

  /**
   * @param message - What the provider said.
   * @param details - The provider's status, its error code and the underlying error.
   */
  constructor(
    message: string,
    details: { readonly status: number; readonly providerCode?: string; readonly cause?: unknown },
  ) {
    super(message, details.cause === undefined ? undefined : { cause: details.cause });
    this.status = details.status;
    this.providerCode = details.providerCode;
  }
}

/** The behavior value of an email adapter: its capabilities, with their literal types.
 * @example type Value = EmailBehaviorValue<{ readonly cancel: true }>;
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailBehaviorValue<Capabilities extends EmailCapabilities = EmailCapabilities> = {
  readonly capabilities: Capabilities;
};

/** A type-only mark an email adapter factory adds to its adapter to type the `provider` option
 * of `send` with its own options. It has no value at run time.
 * @example type Adapter = SesAdapter & EmailExtras<{ configurationSet?: string }>;
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailExtras<Extras> {
  readonly "~emailExtras"?: Extras;
}

/**
 * Declares what an email adapter can do beyond `send`, as the adapter's behavior. The compiler
 * reads it from the configuration without loading the adapter's runtime, and the client of an
 * email is typed by it.
 * @param capabilities - The capabilities, such as `{ cancel: true, status: true }`.
 * @returns Behavior for `defineProviderAdapter`, keeping the literal capabilities.
 * @throws TypeError for a capability that is not one of the six, or a malformed `batch`.
 * @example defineEmailBehavior({ schedule: true, batch: { max: 100, attachments: false, schedule: false } });
 * @experimental Emails are Labs and can change in any release.
 */
export function defineEmailBehavior<const Capabilities extends EmailCapabilities>(
  capabilities: Capabilities,
): ProviderBehavior<EmailBehaviorValue<Capabilities>> {
  if (capabilities === null || typeof capabilities !== "object" || Array.isArray(capabilities))
    throw new TypeError("Email capabilities must be an object.");
  for (const [name, value] of Object.entries(capabilities)) {
    if (name === "batch") {
      assertBatch(value);
      continue;
    }
    if (!FLAGS.has(name))
      throw new TypeError(
        `"${name}" is not an email capability. Use schedule, update, cancel, status, idempotency or batch.`,
      );
    if (value !== true) throw new TypeError(`Email capability ${name} must be true.`);
  }
  return defineProviderBehavior({ capabilities } as unknown as JsonValue) as ProviderBehavior<
    EmailBehaviorValue<Capabilities>
  >;
}

const FLAGS: ReadonlySet<string> = new Set([
  "schedule",
  "update",
  "cancel",
  "status",
  "idempotency",
]);

function assertBatch(value: unknown): void {
  const batch = value as { max?: unknown; attachments?: unknown; schedule?: unknown } | null;
  if (
    batch === null ||
    typeof batch !== "object" ||
    !Number.isSafeInteger(batch.max) ||
    (batch.max as number) < 1 ||
    typeof batch.attachments !== "boolean" ||
    typeof batch.schedule !== "boolean"
  )
    throw new TypeError(
      "Email capability batch must be { max, attachments, schedule }: a positive whole number and two booleans.",
    );
}
