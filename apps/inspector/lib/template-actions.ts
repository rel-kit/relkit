import { INSPECTOR_API_BASE } from "./api-types";
import type { InspectorApiClient } from "./api";
import { retryOnStaleGeneration, type ActionIdentity } from "./inspector-actions";
import type { PdfSize } from "./template-model";

type ActionClient = Pick<InspectorApiClient, "request" | "graph" | "invalidate">;

/** A rendered email, or its size alone when it is larger than the preview limit. */
export interface EmailPreview {
  readonly subject: string;
  readonly from: string | null;
  readonly size: number;
  readonly tooLarge: boolean;
  readonly maxPreviewBytes: number;
  readonly html?: string;
  readonly text?: string;
}

/** Where a test send goes: the entry when its variables are set, the local outbox otherwise. */
export interface EmailDestination {
  readonly destination: "entry" | "outbox";
  readonly entry: string | null;
  readonly missing: readonly string[];
}

/** The answer to a confirmed test send. */
export interface SentEmail extends EmailDestination {
  readonly id: string;
}

/** One email the local outbox holds. */
export interface OutboxEmail {
  readonly id: string;
  readonly email: string;
  readonly entry: string | null;
  readonly from: string;
  readonly to: readonly string[];
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly status: "sent" | "scheduled" | "canceled";
  readonly scheduledAt?: string;
  readonly createdAt: string;
  readonly test?: boolean;
}

/** The local outbox, or why the application keeps none. */
export interface Outbox {
  readonly available: boolean;
  readonly reason?: string;
  readonly emails: readonly OutboxEmail[];
}

/** A rendered PDF, without its content when it is larger than the preview limit. */
export interface PdfRender {
  readonly filename: string;
  readonly size: number;
  readonly pageSize: PdfSize | null;
  readonly pages: number | null;
  readonly tooLarge: boolean;
  readonly maxPreviewBytes: number;
  /** The document, base64-encoded. */
  readonly content?: string;
}

/**
 * Posts one email or PDF action with a fresh idempotency key; after an application reload the
 * action is sent once more on the new generation.
 */
function post<T>(
  client: ActionClient,
  path: string,
  identity: ActionIdentity,
  body: Readonly<Record<string, unknown>>,
): Promise<T> {
  const idempotencyKey = crypto.randomUUID();
  return retryOnStaleGeneration(client, identity, (current) =>
    client.request<T>(`${INSPECTOR_API_BASE}/actions/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": idempotencyKey },
      body: JSON.stringify({ ...current, idempotencyKey, ...body }),
    }),
  );
}

/** Renders an email with an input through the application's `email.render` action. */
export async function renderEmail(
  client: ActionClient,
  identity: ActionIdentity,
  emailId: string,
  input: unknown,
): Promise<EmailPreview> {
  const answer = await post<{ preview: EmailPreview }>(
    client,
    `emails/${encodeURIComponent(emailId)}/render`,
    identity,
    { input },
  );
  return answer.preview;
}

/** Sends a confirmed test of an email to one recipient. */
export async function sendTestEmail(
  client: ActionClient,
  identity: ActionIdentity,
  emailId: string,
  input: unknown,
  to: string,
): Promise<SentEmail> {
  const answer = await post<{ sent: SentEmail }>(
    client,
    `emails/${encodeURIComponent(emailId)}/send`,
    identity,
    { input, to, confirmed: true },
  );
  return answer.sent;
}

/** Renders a PDF, at a preview page size when one is given. */
export async function renderPdf(
  client: ActionClient,
  identity: ActionIdentity,
  pdfId: string,
  input: unknown,
  options: { readonly size?: PdfSize; readonly download?: boolean } = {},
): Promise<PdfRender> {
  const answer = await post<{ pdf: PdfRender }>(
    client,
    `pdfs/${encodeURIComponent(pdfId)}/render`,
    identity,
    { input, ...options },
  );
  return answer.pdf;
}

/** Reads where a test send of an email would go. */
export async function emailDestination(
  client: Pick<InspectorApiClient, "request">,
  emailId: string,
): Promise<EmailDestination> {
  const answer = await client.request<{ destination: EmailDestination }>(
    `${INSPECTOR_API_BASE}/runtime/emails/${encodeURIComponent(emailId)}/destination`,
    { cache: "no-store" },
  );
  return answer.destination;
}

/** Reads the local outbox, newest first as the application stores it. */
export async function emailOutbox(client: Pick<InspectorApiClient, "request">): Promise<Outbox> {
  const answer = await client.request<{ outbox: Outbox }>(
    `${INSPECTOR_API_BASE}/runtime/emails/outbox`,
    { cache: "no-store" },
  );
  return answer.outbox;
}

/**
 * The generation identity of a graph response.
 * @param graph - The active graph.
 * @returns The identity actions name, or undefined before the graph names one.
 */
export function graphIdentity(
  graph: { readonly generationId?: unknown; readonly graphHash?: unknown } | undefined,
): ActionIdentity | undefined {
  return typeof graph?.generationId === "string" && typeof graph.graphHash === "string"
    ? { generationId: graph.generationId, graphHash: graph.graphHash }
    : undefined;
}
