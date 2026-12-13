/**
 * Coded errors the email client throws before any provider request: an operation or option the
 * selected adapter does not declare, a send with no sender, a batch the adapter would refuse, and
 * an email component rendered outside RelKit.
 */

const docs = (code: string) =>
  `https://relkit.dev/docs/errors/${code.toLowerCase().replaceAll("_", "-")}`;

/** A coded error with the message, the next step and the docs link of `WRITING.md`. */
abstract class EmailCodedError extends Error {
  abstract readonly code: string;

  protected constructor(code: string, happened: string, next: string) {
    super(`${code}: ${happened}\n  next: ${next}\n  docs: ${docs(code)}`);
  }
}

/** The label an entry carries in messages: `providers.email (ses)`, or the local outbox. */
export function entryLabel(entry: string | undefined, adapter: string): string {
  return entry === undefined ? "the local outbox" : `providers.${entry} (${adapter})`;
}

/**
 * An optional operation or option of an email reached the runtime for an adapter that does not
 * declare it, through a cast or JavaScript. No provider request was made.
 * @example new EmailOperationUnsupportedError("cancel", "email", "ses");
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailOperationUnsupportedError extends EmailCodedError {
  override readonly name = "EmailOperationUnsupportedError";
  readonly code = "RELKIT_EMAIL_OPERATION_UNSUPPORTED" as const;
  /** The operation or option, such as `cancel` or `scheduledAt`. */
  readonly operation: string;
  /** The key of the `providers` entry. */
  readonly entry: string | undefined;
  /** The adapter id. */
  readonly adapter: string;

  constructor(operation: string, entry: string | undefined, adapter: string) {
    super(
      "RELKIT_EMAIL_OPERATION_UNSUPPORTED",
      `${entryLabel(entry, adapter)} does not support ${operation}, so it was not called.`,
      `Remove ${operation} from the call, or send this email through an entry whose adapter supports it.`,
    );
    this.operation = operation;
    this.entry = entry;
    this.adapter = adapter;
  }
}

/**
 * An email sent through an entry resolved no sender: neither the call, the descriptor, the
 * adapter nor `EMAIL_FROM` names one. No provider request was made.
 * @example new EmailSenderMissingError("orders.receipt", "email", "resend");
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailSenderMissingError extends EmailCodedError {
  override readonly name = "EmailSenderMissingError";
  readonly code = "RELKIT_EMAIL_SENDER_MISSING" as const;

  constructor(email: string, entry: string | undefined, adapter: string) {
    super(
      "RELKIT_EMAIL_SENDER_MISSING",
      `Email ${email} has no sender for ${entryLabel(entry, adapter)}.`,
      `Set one of: \`from\` on the send call, \`from\` on the descriptor, the adapter's \`from\` option, or the variable EMAIL_FROM.`,
    );
  }
}

/**
 * A batch was refused before any provider request: it is longer than the adapter's `batch.max`,
 * or an item carries attachments or `scheduledAt` that the adapter's batch does not take.
 * @example new EmailBatchRefusedError("orders.receipt", "email", "resend", "it has 101 items and the limit is 100");
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailBatchRefusedError extends EmailCodedError {
  override readonly name = "EmailBatchRefusedError";
  readonly code = "RELKIT_EMAIL_BATCH_REFUSED" as const;

  constructor(email: string, entry: string | undefined, adapter: string, why: string) {
    super(
      "RELKIT_EMAIL_BATCH_REFUSED",
      `A batch of ${email} does not fit ${entryLabel(entry, adapter)}: ${why}.`,
      "Split the list into batches within the limit, or send the items that carry attachments or scheduledAt with send.",
    );
  }
}

/**
 * An email component from `relkit/emails` rendered outside RelKit's `render` and `send`, which
 * load the engine first.
 * @example new EmailEngineNotLoadedError("Button");
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailEngineNotLoadedError extends EmailCodedError {
  override readonly name = "EmailEngineNotLoadedError";
  readonly code = "RELKIT_EMAIL_ENGINE_NOT_LOADED" as const;

  constructor(component: string) {
    super(
      "RELKIT_EMAIL_ENGINE_NOT_LOADED",
      `The email component ${component} rendered before RelKit loaded the email engine.`,
      "Render templates with the email client: `context.emails.<name>.render(input)` or `send`, or preview them in the Inspector.",
    );
  }
}

/**
 * A server that has an email started without the email engine installed.
 * @example new EmailEngineMissingError(["react-email"]);
 * @experimental Emails are Labs and can change in any release.
 */
export class EmailEngineMissingError extends EmailCodedError {
  override readonly name = "EmailEngineMissingError";
  readonly code = "RELKIT_EMAIL_ENGINE_MISSING" as const;

  constructor(readonly packages: readonly string[]) {
    const names = packages.join(", ");
    super(
      "RELKIT_EMAIL_ENGINE_MISSING",
      `The application defines an email and ${names} ${packages.length === 1 ? "is" : "are"} not installed.`,
      `Install ${names} with the project's package manager, such as \`npm install ${packages.join(" ")}\`, and start the server again.`,
    );
  }
}
