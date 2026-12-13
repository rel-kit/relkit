/** Provider failures map to the declared errors, calls time out and cancel, and nothing retries. */
import { describe, expect, test } from "vitest";
import { createEmailClient } from "../../src/emails/client.ts";
import { emailOperationFailed, emailSendFailed } from "../../src/emails/errors.ts";
import { EmailProviderError } from "../../src/emails/provider.ts";
import type { EmailOperationContext } from "../../src/emails/provider.types.ts";
import type { DependencyBridge } from "../../src/engine/dependencies.types.ts";
import { entryBinding, input, receipt, recordingProvider } from "./fixtures/clients.ts";

const to = "ada@example.com";

async function failureOf(
  send: (message: unknown, context: EmailOperationContext) => Promise<{ readonly id: string }>,
  extra: Parameters<typeof entryBinding>[2] = {},
) {
  let calls = 0;
  const { provider } = recordingProvider({
    send: (message, context) => {
      calls += 1;
      return send(message, context);
    },
  });
  const client = createEmailClient(
    receipt,
    entryBinding(provider, {}, { emailFrom: "env@example.com", ...extra }),
  );
  const error = await client.send({ to, input }).catch((caught: unknown) => caught);
  return { error, calls };
}

describe("failure mapping", () => {
  test("a provider that never answers times out after the entry's timeout and aborts the call", async () => {
    let signal: AbortSignal | undefined;
    const { error, calls } = await failureOf(
      (_message, context) => {
        signal = context.signal;
        return new Promise(() => undefined);
      },
      { timeoutMs: 20 },
    );
    expect(error).toBeInstanceOf(emailSendFailed);
    expect((error as InstanceType<typeof emailSendFailed>).data).toEqual({
      email: "orders.receipt",
      entry: "email",
      reason: "timeout",
      status: null,
      retryable: true,
    });
    expect(signal?.aborted).toBe(true);
    expect(calls).toBe(1);
  });

  test("a dropped connection is a retryable network failure", async () => {
    const { error, calls } = await failureOf(async () => {
      throw new TypeError("fetch failed: socket hang up");
    });
    expect((error as InstanceType<typeof emailSendFailed>).data).toMatchObject({
      reason: "network",
      status: null,
      retryable: true,
    });
    expect(calls).toBe(1);
  });

  test("429 is a retryable provider failure and 422 is not", async () => {
    const limited = await failureOf(async () => {
      throw new EmailProviderError("Too many requests", { status: 429 });
    });
    expect((limited.error as InstanceType<typeof emailSendFailed>).data).toMatchObject({
      reason: "provider",
      status: 429,
      retryable: true,
    });
    const refused = await failureOf(async () => {
      throw new EmailProviderError("Invalid recipient", {
        status: 422,
        providerCode: "validation_error",
      });
    });
    expect((refused.error as InstanceType<typeof emailSendFailed>).data).toMatchObject({
      reason: "provider",
      status: 422,
      retryable: false,
    });
    expect(refused.calls).toBe(1);
  });

  test("a failing get, update or cancel maps to emailOperationFailed with the operation", async () => {
    const { provider } = recordingProvider({
      cancel: async () => {
        throw new EmailProviderError("Not found", { status: 404 });
      },
    });
    const client = createEmailClient(receipt, entryBinding(provider, { cancel: true }));
    const error = await client.cancel("em_1").catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(emailOperationFailed);
    expect((error as InstanceType<typeof emailOperationFailed>).data).toMatchObject({
      operation: "cancel",
      reason: "provider",
      status: 404,
      retryable: false,
    });
  });

  test("an aborted invocation cancels the provider call and rethrows its own reason", async () => {
    const outer = new AbortController();
    let signal: AbortSignal | undefined;
    const { provider } = recordingProvider({
      send: (_message, context) => {
        signal = context.signal;
        queueMicrotask(() => outer.abort(new Error("invocation cancelled")));
        return new Promise(() => undefined);
      },
    });
    const client = createEmailClient(
      receipt,
      entryBinding(provider, {}, { emailFrom: "env@example.com" }),
      { signal: () => outer.signal },
    );
    const error = await client.send({ to, input }).catch((caught: unknown) => caught);
    expect((error as Error).message).toBe("invocation cancelled");
    expect(signal?.aborted).toBe(true);
  });
});

describe("span", () => {
  test("names the email, entry and operation, and no recipient, subject or body", async () => {
    const spans: { name: string | undefined; attributes: Record<string, unknown> | undefined }[] =
      [];
    const bridge: DependencyBridge = {
      run: async (work, options) => {
        spans.push({
          name: options?.name,
          attributes: options?.attributes as Record<string, unknown>,
        });
        try {
          return await work();
        } catch (cause) {
          throw Object.assign(new Error("wrapped by the bridge"), { cause });
        }
      },
    } as DependencyBridge;
    const { provider } = recordingProvider();
    const client = createEmailClient(
      receipt,
      entryBinding(provider, {}, { emailFrom: "env@example.com" }),
      {
        bridge,
      },
    );
    await client.send({ to, input });
    expect(spans).toEqual([
      {
        name: "relkit.email.send",
        attributes: {
          "relkit.email.id": "orders.receipt",
          "relkit.email.entry": "email",
          "relkit.email.adapter": "resend",
          "relkit.email.operation": "send",
        },
      },
    ]);
    expect(JSON.stringify(spans)).not.toContain(to);
    expect(JSON.stringify(spans)).not.toContain("Receipt");

    const failing = createEmailClient(
      receipt,
      entryBinding(
        recordingProvider({
          send: async () => {
            throw new EmailProviderError("Bad", { status: 400 });
          },
        }).provider,
        {},
        { emailFrom: "env@example.com" },
      ),
      { bridge },
    );
    const error = await failing.send({ to, input }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(emailSendFailed);
  });
});

describe("sender", () => {
  test("an email with no sender of its own is sent from the entry's from", async () => {
    const { messages, provider } = recordingProvider();
    const client = createEmailClient(
      receipt,
      entryBinding(provider, {}, { adapterFrom: "Acme <hello@acme.dev>" }),
    );
    await client.send({ to: "ada@example.com", input });
    expect(messages[0]?.from).toBe("Acme <hello@acme.dev>");
  });
});
