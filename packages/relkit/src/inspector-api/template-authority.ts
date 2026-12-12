/**
 * The application's side of the Inspector's email and PDF actions, which a RelKit server passes to
 * the bridge: renders run here, in the application process, with the descriptor's schema, its
 * template and the bindings handlers use. A test send goes through the entry the email selects when
 * that entry's variables are set, else to the local outbox; a test that went through the entry is
 * also stored in the outbox, marked with the entry's key.
 */
import type { MaybePromise } from "relkit/contracts";
import type { EmailBinding } from "../emails/client.types.js";
import type { EmailDescriptorAny } from "../emails/define-email.types.js";
import type { EmailMessage, EmailOperationContext } from "../emails/provider.types.js";
import { createEmailClient } from "../emails/client.js";
import { renderEmail, resolveEmailText } from "../emails/client-render.js";
import type { LocalEmailOutbox, OutboxEmail } from "../providers-local/emails/outbox.types.js";
import type { PdfBinding } from "../pdfs/client.types.js";
import type { PdfDescriptorAny } from "../pdfs/define-pdf.types.js";
import { renderPdf } from "../pdfs/client-render.js";
import type {
  InspectorEmailActionService,
  InspectorEmailTestDestination,
  InspectorOutbox,
  InspectorPdfActionService,
} from "./template-actions.types.js";
import { NO_OUTBOX_REASON } from "./template-routes.js";

/** The tag that marks an email the Inspector sent as a test. */
export const INSPECTOR_TEST_TAG = "relkit-inspector";

/** What a server supplies to {@link createInspectorEmailActions}. */
export interface InspectorEmailActionsOptions {
  /** Email descriptors by id, from the runtime manifest. */
  readonly emails: Readonly<Record<string, EmailDescriptorAny>>;
  /** The bindings handlers use: the outbox in `relkit dev`, the entry otherwise. */
  readonly bindings: () => MaybePromise<Readonly<Record<string, EmailBinding>>>;
  /** Bindings that send through each email's entry, for a test whose entry's variables are set. */
  readonly entryBindings: () => MaybePromise<Readonly<Record<string, EmailBinding>>>;
  /** The local outbox; undefined outside `relkit dev`, where the application keeps none. */
  readonly outbox: () => LocalEmailOutbox | undefined;
  /** The variables of an entry that are not set. */
  readonly missingVariables: (entry: string) => readonly string[];
}

/**
 * Creates the email authority of the Inspector's actions and outbox read.
 * @param options - Descriptors, bindings, the outbox and the variable check.
 * @returns The service the bridge calls.
 * @example const emails = createInspectorEmailActions({ emails, bindings, entryBindings, outbox, missingVariables });
 * @experimental Emails are Labs and can change in any release.
 */
export function createInspectorEmailActions(
  options: InspectorEmailActionsOptions,
): InspectorEmailActionService {
  const descriptor = async (id: string) => {
    const value = Object.hasOwn(options.emails, id) ? options.emails[id] : undefined;
    const binding = value === undefined ? undefined : (await options.bindings())[id];
    if (value === undefined || binding === undefined)
      throw Object.assign(new Error(`Email ${id} is not declared.`), {
        code: "RELKIT_INSPECTOR_ACTION_NOT_FOUND",
      });
    return { value, binding };
  };
  const destination = async (id: string): Promise<InspectorEmailTestDestination> => {
    const { binding } = await descriptor(id);
    const entry = binding.entry ?? null;
    const missing = entry === null ? [] : options.missingVariables(entry);
    return {
      destination: entry !== null && missing.length === 0 ? "entry" : "outbox",
      entry,
      missing,
    };
  };
  return Object.freeze({
    exists: async (id: string) =>
      Object.hasOwn(options.emails, id) && id in (await options.bindings()),
    render: async ({ emailId, input }) => {
      const { value, binding } = await descriptor(emailId);
      const sender = (await options.entryBindings())[emailId] ?? binding;
      const rendered = await renderEmail(value, input, binding.loadTemplate);
      const from =
        resolveEmailText(value.from, input) ?? sender.adapterFrom ?? sender.emailFrom ?? null;
      return { ...rendered, from };
    },
    destination,
    // The action's idempotency key stays with the bridge: an adapter without `idempotency` refuses one.
    send: async ({ emailId, input, to }) => {
      const { value, binding } = await descriptor(emailId);
      const target = await destination(emailId);
      const outbox = options.outbox();
      const through =
        target.destination === "entry" ? (await options.entryBindings())[emailId] : binding;
      if (through === undefined) throw new Error(`Email ${emailId} has no binding.`);
      const copy = outbox?.provider(emailId, binding.entry);
      const provider =
        target.destination === "outbox" && copy !== undefined ? marked(copy) : through.provider;
      const client = createEmailClient(value, {
        ...through,
        outbox: target.destination === "outbox" || through.outbox,
        provider:
          target.destination === "entry" && copy !== undefined
            ? keepCopy(through.provider, marked(copy))
            : provider,
      });
      const sent = await client.send({ to, input });
      return { ...target, id: sent.id };
    },
    outbox: async (): Promise<InspectorOutbox> => {
      const outbox = options.outbox();
      if (outbox === undefined) return { available: false, reason: NO_OUTBOX_REASON, emails: [] };
      return { available: true, emails: (await outbox.sent()).map(outboxEmail) };
    },
  } satisfies InspectorEmailActionService);
}

/** What a server supplies to {@link createInspectorPdfActions}. */
export interface InspectorPdfActionsOptions {
  /** PDF descriptors by id, from the runtime manifest. */
  readonly pdfs: Readonly<Record<string, PdfDescriptorAny>>;
  /** The bindings handlers use. */
  readonly bindings: () => Readonly<Record<string, PdfBinding>>;
}

/**
 * Creates the PDF authority of the Inspector's `pdf.render`. A preview size renders a copy of the
 * descriptor at that size; the handler's client keeps the descriptor's.
 * @param options - Descriptors and bindings.
 * @returns The service the bridge calls.
 * @example const pdfs = createInspectorPdfActions({ pdfs, bindings });
 * @experimental PDFs are Labs and can change in any release.
 */
export function createInspectorPdfActions(
  options: InspectorPdfActionsOptions,
): InspectorPdfActionService {
  return Object.freeze({
    exists: (id: string) => Object.hasOwn(options.pdfs, id) && id in options.bindings(),
    render: async ({ pdfId, input, size }) => {
      const value = options.pdfs[pdfId];
      const binding = options.bindings()[pdfId];
      if (value === undefined || binding === undefined)
        throw Object.assign(new Error(`PDF ${pdfId} is not declared.`), {
          code: "RELKIT_INSPECTOR_ACTION_NOT_FOUND",
        });
      const rendered = await renderPdf(
        size === undefined || size === value.size ? value : { ...value, size },
        input,
        binding,
      );
      return { bytes: rendered.bytes, filename: rendered.filename };
    },
  } satisfies InspectorPdfActionService);
}

type Provider = EmailBinding["provider"];

/** Stores the message with the Inspector's test tag. */
function marked(provider: Provider): Provider {
  return {
    ...provider,
    send: (message: EmailMessage<unknown>, context: EmailOperationContext) =>
      provider.send(
        { ...message, tags: { ...message.tags, [INSPECTOR_TEST_TAG]: "test" } },
        context,
      ),
  };
}

/** Sends through the entry, then keeps a copy in the outbox. */
function keepCopy(entry: Provider, copy: Provider): Provider {
  return {
    ...entry,
    send: async (message, context) => {
      const result = await entry.send(message, context);
      await copy.send(message, context);
      return result;
    },
  };
}

function outboxEmail(email: OutboxEmail) {
  return {
    id: email.id,
    email: email.email,
    entry: email.entry,
    from: email.from,
    to: [...email.to],
    subject: email.subject,
    html: email.html,
    text: email.text,
    status: email.status,
    ...(email.scheduledAt === undefined ? {} : { scheduledAt: email.scheduledAt }),
    createdAt: email.createdAt,
    ...(email.tags[INSPECTOR_TEST_TAG] === undefined ? {} : { test: true }),
  };
}
