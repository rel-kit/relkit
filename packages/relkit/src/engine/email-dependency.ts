/**
 * Builds `context.emails.<name>`: the client of the email a handler declared, over the binding the
 * server gives that email (its entry, adapter, provider and template loader). The client runs its
 * provider calls through the invocation's bridge, so each one is a span of the invocation.
 */
import { createEmailClient } from "../emails/client.js";
import type { EmailBinding, EmailClientAny } from "../emails/client.types.js";
import type { EmailDescriptorAny } from "../emails/define-email.types.js";
import type { DependencyClientBuildOptions } from "./dependencies.types.js";
import { DependencyNotConfiguredError } from "./dependency-errors.js";

const OPERATIONS = ["render", "send", "sendBatch", "get", "update", "cancel"] as const;

/**
 * Creates the client of one declared email.
 * @param name - The name the handler declared it under.
 * @param source - The email's binding, or undefined when the host bound none.
 * @param options - The invocation's declarations, bridge and signal.
 * @returns The client; with no binding, every operation fails as not configured.
 */
export function createEmailDependencyClient(
  name: string,
  source: unknown,
  options: DependencyClientBuildOptions,
): EmailClientAny {
  const declaration = options.dependencies?.emails?.[name] as EmailDescriptorAny | undefined;
  if (declaration === undefined || !isBinding(source)) {
    const missing = () => Promise.reject(new DependencyNotConfiguredError("emails", name));
    return Object.freeze(
      Object.fromEntries(OPERATIONS.map((operation) => [operation, missing])),
    ) as unknown as EmailClientAny;
  }
  return createEmailClient(declaration, source, {
    ...(options.bridge === undefined ? {} : { bridge: options.bridge }),
    ...(options.signal === undefined ? {} : { signal: options.signal }),
  });
}

function isBinding(value: unknown): value is EmailBinding {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as EmailBinding).loadTemplate === "function" &&
    typeof (value as EmailBinding).provider?.send === "function"
  );
}
