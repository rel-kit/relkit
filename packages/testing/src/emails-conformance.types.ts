/** The shapes the email conformance suite takes from an adapter's test. */
import type { EmailCapabilities, EmailMessage, EmailProvider } from "relkit/emails/provider";

/**
 * One email as the provider received it, decoded by the adapter's test from its stub's request.
 * @experimental Emails are Labs and can change in any release.
 */
export interface DeliveredEmail {
  readonly from: string;
  readonly to: readonly string[];
  readonly cc: readonly string[];
  readonly bcc: readonly string[];
  readonly replyTo?: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly tags?: Readonly<Record<string, string>>;
  readonly attachments: readonly {
    readonly filename: string;
    readonly bytes: Uint8Array;
    readonly contentType?: string;
  }[];
  readonly idempotencyKey?: string;
  readonly scheduledAt?: Date;
}

/**
 * The failure the provider gives to the next call: an answer with an HTTP status, or a dropped
 * connection.
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailFailure = { readonly status: number } | { readonly network: true };

/**
 * What an adapter's test hands the suite.
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailsConformanceOptions {
  /** A fresh provider for one case, over the test's stub or store. */
  readonly create: () => EmailProvider<unknown>;
  /** The capabilities the adapter declares. */
  readonly capabilities: EmailCapabilities;
  /** The email the provider received under `id`, decoded from the stub's request. */
  readonly delivered: (id: string) => Promise<DeliveredEmail | undefined>;
  /** Makes the next provider call fail. */
  readonly fail: (failure: EmailFailure) => void;
  /** Fields the provider has no place for and the adapter drops, such as useSend's `tags`. */
  readonly drops?: readonly ("tags" | "contentType")[];
}

/**
 * The cases of the email suite, in run order.
 * @experimental Emails are Labs and can change in any release.
 */
export type EmailsConformanceCaseId =
  | "declared-matches-implemented"
  | "send-body"
  | "attachments"
  | "provider-failure"
  | "network-failure"
  | "abort"
  | "schedule"
  | "idempotency"
  | "status"
  | "update"
  | "cancel"
  | "batch";

/** A message every case starts from. */
export type ConformanceMessage = EmailMessage<unknown>;
