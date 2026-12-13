/**
 * Runtime entry: the email adapter itself and the registration RelKit's server uses to create it
 * for each entry that selects `starterEmail()`. RelKit validates the input, renders HTML and text,
 * resolves the sender and maps failures; the adapter receives a finished message and stores it.
 * Replace the store with calls to your provider's API (see `http.ts`).
 */
import {
  EmailProviderError,
  type EmailBatchResult,
  type EmailDeliveryState,
  type EmailMessage,
  type EmailOperationContext,
  type EmailProvider,
  type EmailStatus,
} from "relkit/emails/provider";
import type { RuntimeProviderIntegration } from "relkit/provider";
import type { StarterEmailExtras } from "./index.js";

/** One email as the store keeps it. */
export interface StoredEmail extends Omit<EmailMessage<StarterEmailExtras>, "scheduledAt"> {
  readonly id: string;
  readonly status: EmailDeliveryState;
  readonly scheduledAt?: Date;
}

/** Where emails live. Swap it for a client of your provider; tests pass one that fails. */
export interface StarterEmailStore {
  put(email: StoredEmail): Promise<void>;
  get(id: string): Promise<StoredEmail | undefined>;
}

/** Settings of one adapter. */
export interface StarterEmailProviderOptions {
  /** Where emails are kept; an in-memory map by default. */
  readonly store?: StarterEmailStore;
}

/** Keeps emails in a map, in the order sent. */
export function memoryEmailStore(): StarterEmailStore & { list(): readonly StoredEmail[] } {
  const emails = new Map<string, StoredEmail>();
  return {
    put: async (email) => {
      emails.set(email.id, email);
    },
    get: async (id) => emails.get(id),
    list: () => [...emails.values()],
  };
}

/**
 * Creates the adapter. It implements every operation of the contract.
 * @param options - The store.
 * @returns An adapter that passes `@relkit/testing/emails-conformance`.
 */
export function createStarterEmailProvider(
  options: StarterEmailProviderOptions = {},
): Required<EmailProvider<StarterEmailExtras>> {
  const store = options.store ?? memoryEmailStore();
  const sentKeys = new Map<string, string>();
  let next = 0;
  const known = async (id: string, context: EmailOperationContext) => {
    context.signal.throwIfAborted();
    const email = await store.get(id);
    // A provider's 404 becomes EmailProviderError, so RelKit maps it to emailOperationFailed.
    if (email === undefined) throw new EmailProviderError(`No email ${id}`, { status: 404 });
    return email;
  };
  const scheduled = async (id: string, context: EmailOperationContext) => {
    const email = await known(id, context);
    if (email.status !== "scheduled")
      throw new EmailProviderError(`Email ${id} is ${email.status}, not scheduled`, {
        status: 409,
      });
    return email;
  };
  const send = async (
    message: EmailMessage<StarterEmailExtras>,
    context: EmailOperationContext,
  ): Promise<{ readonly id: string }> => {
    context.signal.throwIfAborted();
    const key = message.idempotencyKey;
    const repeated = key === undefined ? undefined : sentKeys.get(key);
    if (repeated !== undefined) return { id: repeated };
    const id = `starter_${++next}`;
    const { scheduledAt, ...rest } = message;
    await store.put({
      ...rest,
      id,
      status: scheduledAt === undefined ? "sent" : "scheduled",
      ...(scheduledAt === undefined ? {} : { scheduledAt }),
    });
    if (key !== undefined) sentKeys.set(key, id);
    return { id };
  };
  return {
    send,
    sendBatch: async (messages, context): Promise<readonly EmailBatchResult[]> => {
      context.signal.throwIfAborted();
      const results: EmailBatchResult[] = [];
      for (const message of messages) {
        try {
          results.push(await send(message, context));
        } catch (error) {
          if (!(error instanceof EmailProviderError)) throw error;
          results.push({ error: { message: error.message, status: error.status } });
        }
      }
      return results;
    },
    get: async (id, context): Promise<EmailStatus> => {
      const email = await known(id, context);
      return {
        id,
        status: email.status,
        providerStatus: email.status,
        ...(email.scheduledAt === undefined ? {} : { scheduledAt: email.scheduledAt }),
      };
    },
    update: async (id, change, context) => {
      const email = await scheduled(id, context);
      await store.put({ ...email, scheduledAt: change.scheduledAt });
      return { id };
    },
    cancel: async (id, context) => {
      const email = await scheduled(id, context);
      await store.put({ ...email, status: "canceled" });
      return { id };
    },
  };
}

/** The store every entry of a running server shares. */
const serverStore = memoryEmailStore();

/** The emails a running server has sent through the starter, oldest first. */
export function sentEmails(): readonly StoredEmail[] {
  return serverStore.list();
}

/** Registers the adapter for the adapter id `starterEmail()` names. */
export const runtimeIntegration = Object.freeze({
  kind: "runtime-integration",
  integrationId: "email-starter",
  registrations: Object.freeze([
    {
      capability: "email",
      adapterId: "starter-memory-email",
      protocolVersion: 1,
      create: () => ({ value: createStarterEmailProvider({ store: serverStore }) }),
    },
  ]),
}) satisfies RuntimeProviderIntegration<"email-starter">;
