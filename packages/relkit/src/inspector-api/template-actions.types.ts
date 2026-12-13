import type { MaybePromise } from "relkit/contracts";

/** The page sizes the Inspector's PDF presets pass to `pdf.render`. */
export type InspectorPdfSize = "a4" | "letter";

/** A render of one email with an input, in the application process. */
export interface InspectorEmailRenderRequest {
  readonly emailId: string;
  readonly input: unknown;
  readonly signal?: AbortSignal;
}

/** What `email.render` returns: the subject, the sender and both body parts. */
export interface InspectorEmailRendered {
  readonly subject: string;
  /** The sender the email resolves, or null when neither the descriptor nor `EMAIL_FROM` gives one. */
  readonly from: string | null;
  readonly html: string;
  readonly text: string;
}

/** A test send of one email to one recipient, after the dialog's confirmation. */
export interface InspectorEmailSendRequest extends InspectorEmailRenderRequest {
  readonly to: string;
  readonly idempotencyKey: string;
}

/** Where a test send goes: the entry the email selects, or the local outbox. */
export interface InspectorEmailTestDestination {
  readonly destination: "entry" | "outbox";
  /** The key of the entry in `providers` the email selects, or null with no email entry. */
  readonly entry: string | null;
  /** The entry's variables that are not set; the test then goes to the outbox. */
  readonly missing: readonly string[];
}

/** What `email.send` returns. */
export interface InspectorEmailSent extends InspectorEmailTestDestination {
  /** The provider's id of the email, or the outbox id. */
  readonly id: string;
}

/** One email the local outbox holds, as the Outbox tab shows it. */
export interface InspectorOutboxEmail {
  readonly id: string;
  readonly email: string;
  /** The entry the email was sent through or stands in for; null with no email entry. */
  readonly entry: string | null;
  readonly from: string;
  readonly to: readonly string[];
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly status: string;
  readonly scheduledAt?: string;
  readonly createdAt: string;
  /** True for a test the Inspector sent through the entry; the copy is kept here. */
  readonly test?: boolean;
}

/** What the outbox read returns: the emails in send order, or why there are none. */
export interface InspectorOutbox {
  readonly available: boolean;
  /** Why the application has no local outbox, when `available` is false. */
  readonly reason?: string;
  readonly emails: readonly InspectorOutboxEmail[];
}

/** The application's email authority for the Inspector's actions and the outbox read. */
export interface InspectorEmailActionService {
  readonly exists?: (emailId: string) => MaybePromise<boolean>;
  readonly render: (request: InspectorEmailRenderRequest) => MaybePromise<InspectorEmailRendered>;
  readonly send?: (request: InspectorEmailSendRequest) => MaybePromise<InspectorEmailSent>;
  readonly destination?: (emailId: string) => MaybePromise<InspectorEmailTestDestination>;
  readonly outbox?: () => MaybePromise<InspectorOutbox>;
}

/** A render of one PDF, at the descriptor's page size unless a preview passes another. */
export interface InspectorPdfRenderRequest {
  readonly pdfId: string;
  readonly input: unknown;
  /** A preview size; `render` of a handler's PDF client takes none. */
  readonly size?: InspectorPdfSize;
  readonly signal?: AbortSignal;
}

/** What the application's PDF authority returns for one render. */
export interface InspectorPdfRendered {
  readonly bytes: Uint8Array;
  readonly filename: string;
}

/** The application's PDF authority for the Inspector's `pdf.render`. */
export interface InspectorPdfActionService {
  readonly exists?: (pdfId: string) => MaybePromise<boolean>;
  readonly render: (request: InspectorPdfRenderRequest) => MaybePromise<InspectorPdfRendered>;
}
