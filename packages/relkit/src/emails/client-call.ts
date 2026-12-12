/**
 * Runs one provider call of an email: inside the invocation's span when a bridge is given, with a
 * timeout of 30 seconds that the entry's `timeout` changes, cancelled through the abort signal of
 * `EmailOperationContext`. A provider failure maps to `emailSendFailed` or `emailOperationFailed`;
 * RelKit does not retry. The span names the email and the entry, never a recipient or a body.
 */
import type { DependencyBridge } from "../engine/dependencies.types.js";
import type { EmailBinding } from "./client.types.js";
import { emailOperationFailed, emailSendFailed, type EmailFailureReason } from "./errors.js";
import type { EmailOperationContext } from "./provider.types.js";
import { EmailProviderError } from "./provider.js";

/**
 * The default time a provider call may take.
 * @experimental Emails are Labs and can change in any release.
 */
export const EMAIL_TIMEOUT_MS = 30_000;

/** What a call runs inside: the invocation's bridge and signal, when there is an invocation. */
export interface EmailCallScope {
  readonly bridge?: DependencyBridge;
  readonly signal?: () => AbortSignal | undefined;
}

/** One provider call and how its failure maps. */
export interface EmailCall<A> {
  readonly email: string;
  readonly operation: "send" | "sendBatch" | "get" | "update" | "cancel";
  readonly work: (context: EmailOperationContext) => Promise<A>;
}

class EmailTimeout extends Error {}

/**
 * Runs a provider call and maps its failure.
 * @param binding - The email's binding.
 * @param scope - The invocation's bridge and signal.
 * @param call - The call.
 * @returns The provider's result.
 * @throws emailSendFailed or emailOperationFailed; a cancelled invocation's own error.
 */
export async function runEmailCall<A>(
  binding: EmailBinding,
  scope: EmailCallScope,
  call: EmailCall<A>,
): Promise<A> {
  const work = () => guarded(binding, scope, call);
  if (scope.bridge === undefined) return work();
  try {
    return await scope.bridge.run(work, {
      name: `relkit.email.${call.operation}`,
      kind: "client",
      attributes: {
        "relkit.email.id": call.email,
        "relkit.email.entry": binding.entry ?? "outbox",
        "relkit.email.adapter": binding.adapter,
        "relkit.email.operation": call.operation,
      },
    });
  } catch (error) {
    // The bridge records the failure on the span and wraps it; the caller gets the declared error.
    throw declaredCause(error) ?? error;
  }
}

async function guarded<A>(
  binding: EmailBinding,
  scope: EmailCallScope,
  call: EmailCall<A>,
): Promise<A> {
  const outer = scope.signal?.();
  const controller = new AbortController();
  const timeoutMs = binding.timeoutMs ?? EMAIL_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const reason = new EmailTimeout(`The provider did not answer within ${timeoutMs} ms.`);
      controller.abort(reason);
      reject(reason);
    }, timeoutMs);
  });
  let cancel = () => undefined as void;
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => {
      controller.abort(outer?.reason);
      reject(outer?.reason);
    };
  });
  outer?.addEventListener("abort", cancel, { once: true });
  try {
    if (outer?.aborted) throw outer.reason;
    const context: EmailOperationContext = Object.freeze({
      signal: controller.signal,
      entry: binding.entry ?? "outbox",
    });
    return await Promise.race([call.work(context), timedOut, cancelled]);
  } catch (cause) {
    if (outer?.aborted) throw outer.reason ?? cause;
    throw failure(binding, call, cause);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", cancel);
  }
}

function failure(binding: EmailBinding, call: EmailCall<unknown>, cause: unknown): Error {
  const reason: EmailFailureReason =
    cause instanceof EmailTimeout ? "timeout" : isProviderError(cause) ? "provider" : "network";
  const status = reason === "provider" ? (cause as EmailProviderError).status : null;
  const data = {
    email: call.email,
    entry: binding.entry ?? "outbox",
    reason,
    status,
    retryable: reason !== "provider" || status === 429 || (status !== null && status >= 500),
  };
  // A declared error is frozen and carries its data only; the bridge records the cause on the span.
  return call.operation === "send" || call.operation === "sendBatch"
    ? new emailSendFailed(data)
    : new emailOperationFailed({ ...data, operation: call.operation });
}

function isProviderError(value: unknown): value is EmailProviderError {
  return (
    value instanceof EmailProviderError ||
    (value instanceof Error &&
      value.name === "EmailProviderError" &&
      typeof (value as { status?: unknown }).status === "number")
  );
}

/** The declared error a bridge failure wraps, when it wraps one of the two. */
function declaredCause(error: unknown): Error | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current !== null && typeof current === "object"; depth += 1) {
    if (current instanceof emailSendFailed || current instanceof emailOperationFailed)
      return current as Error;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}
