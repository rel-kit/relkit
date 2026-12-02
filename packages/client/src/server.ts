/**
 * Adds request-time tracing to the server transport on Bun and Node without loading frontend
 * bindings. TanStack hydration is exposed by @relkit/client/server/tanstack-query
 * and requires that integration's documented frontend peers.
 */
import { injectTraceContext } from "relkit/contracts";
import { currentExecutionContext, publicTrace, RelkitSpan, spanContext } from "relkit/invocation";
import type { AnyContractRouter, ContractRouterClient } from "@orpc/contract";
import { createClient } from "./transport.js";
import type { CreateClientOptions } from "./index.types.js";
import type { DefaultContract } from "./index.js";

/** Server client for Bun and Node with operation-time W3C propagation. Response bodies remain untouched.
 * @typeParam Contract - Declared Contract type retained by this operation.
 * @param options - Existing public configuration and authority.
 * @returns A typed server client with operation-time trace propagation.
 */
export function createServerClient<Contract extends AnyContractRouter = DefaultContract>(
  options: CreateClientOptions,
): ContractRouterClient<Contract> {
  const fetcher = options.fetch ?? globalThis.fetch;
  return createClient<Contract>({
    ...options,
    fetch: ((input, init) =>
      publicTrace.span(
        "relkit.client.request",
        {
          kind: "client",
          attributes: { "http.request.method": init?.method ?? "POST" },
        },
        () => {
          const headers = new Headers(init?.headers);
          const active = currentExecutionContext()?.span;
          if (active instanceof RelkitSpan) injectTraceContext(headers, spanContext(active));
          return fetcher(input, { ...init, headers });
        },
      )) as typeof globalThis.fetch,
  });
}
