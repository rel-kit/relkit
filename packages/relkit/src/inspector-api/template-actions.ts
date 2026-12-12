/**
 * Dispatches the email and PDF actions: `email.render`, `email.send` and `pdf.render`. Each runs in
 * the application process through its own email or PDF authority, which validates the input
 * against the descriptor's schema, so a preview is what production renders. A preview larger than
 * `maxPreviewBytes` returns its size without its content. A test send needs the dialog's
 * confirmation, checked before anything renders, sends or is stored.
 */
import { Effect } from "effect";
import { observeExecution } from "relkit/contracts/operation";
import { InspectorActionError } from "./actions-errors.js";
import { nativeAttempt, projectionAttempt } from "./native-edge.js";
import type { InspectorActionRequest, InspectorActionServices } from "./actions.types.js";
import type { InspectorPdfSize } from "./template-actions.types.js";

/** Actions this module dispatches. */
export const TEMPLATE_ACTIONS: ReadonlySet<string> = new Set([
  "email.render",
  "email.send",
  "pdf.render",
]);

const PDF_SIZES: ReadonlySet<string> = new Set(["a4", "letter"]);

/**
 * Renders an email or a PDF, or sends a test email.
 * @param request - Parsed action; `body.input` holds the descriptor's input.
 * @param actions - The active generation's authorities.
 * @param maxPreviewBytes - Largest preview returned with its content.
 * @returns The preview, or the send's result, under `preview`, `pdf` or `sent`.
 */
export const dispatchTemplateActionEffect = Effect.fn("Inspector.dispatchTemplateAction")(
  function* (
    request: InspectorActionRequest,
    actions: InspectorActionServices,
    maxPreviewBytes: number,
  ) {
    const signal = request.signal === undefined ? {} : { signal: request.signal };
    if (request.action === "pdf.render") {
      const service = actions.pdfs;
      if (service === undefined) return yield* unsupported;
      const size = yield* projectionAttempt(() => pdfSize(request.body.size));
      yield* found(service.exists, service, request.targetId);
      const rendered = yield* nativeAttempt(() =>
        service.render({
          pdfId: request.targetId,
          input: request.body.input,
          ...(size === undefined ? {} : { size }),
          ...signal,
        }),
      );
      const bytes = rendered.bytes;
      const tooLarge = bytes.byteLength > maxPreviewBytes && request.body.download !== true;
      return {
        pdf: {
          filename: rendered.filename,
          size: bytes.byteLength,
          pageSize: size ?? null,
          pages: pdfPageCount(bytes),
          tooLarge,
          maxPreviewBytes,
          ...(tooLarge ? {} : { content: base64(bytes) }),
        },
      };
    }
    const service = actions.emails;
    if (service === undefined) return yield* unsupported;
    if (request.action === "email.send") {
      // Refused before anything renders: no confirmation, nothing sent and nothing stored.
      if (request.body.confirmed !== true)
        return yield* Effect.fail(
          new InspectorActionError("RELKIT_INSPECTOR_EMAIL_SEND_UNCONFIRMED", 428),
        );
      const to = yield* projectionAttempt(() => recipient(request.body.to));
      const send = service.send;
      if (send === undefined) return yield* unsupported;
      yield* found(service.exists, service, request.targetId);
      const sent = yield* nativeAttempt(() =>
        send.call(service, {
          emailId: request.targetId,
          input: request.body.input,
          to,
          idempotencyKey: request.idempotencyKey,
          ...signal,
        }),
      );
      return {
        sent: {
          id: sent.id,
          destination: sent.destination,
          entry: sent.entry,
          missing: [...sent.missing],
        },
      };
    }
    yield* found(service.exists, service, request.targetId);
    const rendered = yield* nativeAttempt(() =>
      service.render({ emailId: request.targetId, input: request.body.input, ...signal }),
    );
    const size = new TextEncoder().encode(rendered.html).byteLength;
    const tooLarge = size > maxPreviewBytes;
    return {
      preview: {
        subject: rendered.subject,
        from: rendered.from,
        size,
        tooLarge,
        maxPreviewBytes,
        ...(tooLarge ? {} : { html: rendered.html, text: rendered.text }),
      },
    };
  },
  (effect) => observeExecution("inspector", "dispatchTemplateAction", effect),
);

const unsupported = Effect.fail(
  new InspectorActionError("RELKIT_INSPECTOR_ACTION_UNSUPPORTED", 501),
);

/** Fails with not-found when the authority says the descriptor does not exist. */
const found = (
  exists: ((id: string) => unknown) | undefined,
  self: unknown,
  id: string,
): Effect.Effect<void, unknown> =>
  exists === undefined
    ? Effect.void
    : Effect.flatMap(
        nativeAttempt(() => exists.call(self, id)),
        (present) =>
          present === true
            ? Effect.void
            : Effect.fail(new InspectorActionError("RELKIT_INSPECTOR_ACTION_NOT_FOUND", 404)),
      );

/**
 * Accepts an optional preview page size.
 * @param value - Body field.
 * @returns The size, or undefined for the descriptor's.
 */
function pdfSize(value: unknown): InspectorPdfSize | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "string" && PDF_SIZES.has(value)) return value as InspectorPdfSize;
  throw new InspectorActionError("RELKIT_INSPECTOR_ACTION_REQUEST_INVALID", 400);
}

/**
 * Accepts one recipient address.
 * @param value - Body field.
 * @returns The trimmed address.
 */
function recipient(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < 3 || text.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(text))
    throw new InspectorActionError("RELKIT_INSPECTOR_ACTION_REQUEST_INVALID", 400);
  return text;
}

/**
 * Counts the pages of a PDF from its page objects, or from its page tree when the objects are
 * compressed.
 * @param bytes - The document.
 * @returns The page count, or null when the document names none.
 */
export function pdfPageCount(bytes: Uint8Array): number | null {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000)
    text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  const pages = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g)?.length ?? 0;
  if (pages > 0) return pages;
  const counts = [...text.matchAll(/\/Type\s*\/Pages[^>]*?\/Count\s+(\d+)/g)].map((match) =>
    Number(match[1]),
  );
  return counts.length === 0 ? null : Math.max(...counts);
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}
