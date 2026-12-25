import { vi } from "vitest";
import { api } from "../../src/api.js";
import type { ApiRoute } from "../../src/api.types.js";
import type { ClientRouteContract } from "../../src/index.types.js";
import type { ClientRouteEntry } from "../../src/rest-routes.types.js";

/** A route contract as the generated client registry writes it. */
export type FixtureRoute<Operation extends "query" | "mutation", Input, Output> = ApiRoute<
  ClientRouteContract<Input, Output, never> & { readonly operation: Operation }
>;

/** An answer that waits until the test gives it. */
export type HeldAnswer = ReturnType<typeof Promise.withResolvers<void>>;

/** Answers one route call; throw a `Response` to answer with a failure. */
export type RouteHandler = (input: never) => unknown;

/** The routes under test by `service.function`, queries apart from mutations. */
export interface BackendRoutes {
  readonly queries: Readonly<Record<string, RouteHandler>>;
  readonly mutations?: Readonly<Record<string, RouteHandler>>;
  /** Answers the request that opens a channel; without it the backend refuses. */
  readonly channel?: (signal: AbortSignal) => Promise<Response>;
}

/** Controls of the backend that `fetch` reaches. */
export interface Backend {
  /** Every route call in order, as `[name, input]`. */
  readonly calls: [name: string, input: unknown][];
  /** The session the backend answers, which the identity document reports. */
  session: string;
  /** While set, the identity document waits for it. */
  held?: Promise<void> | undefined;
  /** The status the identity document fails with, while set. */
  identityFailure?: number | undefined;
  /** Leaves out who is signed in, as a server before this field does. */
  hidesSignedIn?: boolean;
  /** While set, the refusal of a mutation from an outdated session waits for it. */
  refusal?: Promise<void> | undefined;
}

/**
 * Replaces `fetch` with a backend that serves the identity, the route table and the routes.
 * @param routes - Handlers of the routes under test.
 * @returns The calls the client made and the session control.
 */
export function backend(routes: BackendRoutes): Backend {
  const state: Backend = { calls: [], session: "session-ada" };
  const handlers = { ...routes.queries, ...routes.mutations };
  const entries = Object.keys(handlers).map((name): ClientRouteEntry => ({
    id: name,
    api: name.split("."),
    method: "POST",
    path: `/${name}`,
    request: { kind: "whole-body" },
    stream: null,
    operation: name in routes.queries ? "query" : "mutation",
    errors: [],
  }));
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input);
    init?.signal?.throwIfAborted();
    if (pathname === "/_relkit/v1/client/identity") {
      await state.held;
      if (state.identityFailure !== undefined)
        return new Response(null, { status: state.identityFailure });
      const signedIn = state.session !== "session-visitor";
      return Response.json({
        ...identity(state.session),
        ...(state.hidesSignedIn === true ? {} : { signedIn }),
      });
    }
    if (pathname === "/_relkit/v1/client/routes") return Response.json({ routes: entries });
    if (pathname.endsWith("/relkit.realtime.subscribe") && routes.channel !== undefined)
      return routes.channel(init!.signal!);
    const name = pathname.slice(1);
    const handler = handlers[name];
    if (handler === undefined) return new Response(null, { status: 404 });
    const body = JSON.parse(String(init?.body ?? "{}")) as never;
    state.calls.push([name, body]);
    const expected = new Headers(init?.headers).get("x-relkit-identity-scope");
    const isStale = expected !== null && expected !== state.session;
    if (isStale && name in (routes.mutations ?? {})) {
      await state.refusal;
      return new Response(null, { status: 409 });
    }
    try {
      return Response.json(await handler(body));
    } catch (failure) {
      if (failure instanceof Response) return failure;
      throw failure;
    }
  });
  return state;
}

/**
 * Reads the generated `api` object with the types of the fixture's routes.
 * @typeParam Tree - Services and their routes.
 * @returns The lazy `api` object.
 */
export function fixtureApi<Tree>(): Tree {
  return api as unknown as Tree;
}

/**
 * Builds the identity document of one session.
 * @param session - The session epoch, which changes with the user.
 * @returns The document the client loads first.
 */
function identity(session: string) {
  return {
    protocol: "relkit.client-identity",
    version: 1,
    applicationId: "fixture",
    publicFingerprint: "fingerprint",
    issuedAt: "2026-01-01T00:00:00.000Z",
    identityScope: session,
    sessionEpoch: session,
  };
}
