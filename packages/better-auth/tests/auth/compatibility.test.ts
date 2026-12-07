/** Checks native Promise cancellation settlement.
 * Actual compatibility adapters retain Request identity and database ownership.
 */
import { expect, it } from "@effect/vitest";
import { Deferred, Effect } from "effect";
import { authNativeAdapter } from "../../src/activation.js";
import { AuthService, authNativeOf } from "../../src/auth.service.js";
import { authTestDatabase, managedTestAuth, nativeAuthStub } from "./auth-test-layer.js";

it.effect("Request abort reaches the SDK but Promise completion waits for native settlement", () =>
  Effect.gen(function* () {
    const started = yield* Deferred.make<void>();
    const finish = yield* Deferred.make<void>();
    const events: string[] = [];
    const database = yield* authTestDatabase();
    let received: Request | undefined;
    const native = nativeAuthStub({
      handler: (request) => {
        received = request;
        Effect.runSync(Deferred.succeed(started, undefined));
        return Effect.runPromise(Deferred.await(finish)).then(() => {
          events.push("native settled");
          return new Response("ok");
        });
      },
    });
    const owner = yield* managedTestAuth(
      { database, options: {}, basePath: "/api/auth" },
      Effect.succeed(native),
    );
    const service = yield* Effect.promise(() => owner.runPromise(AuthService));
    const auth = authNativeAdapter(owner, authNativeOf(service));
    const caller = new AbortController();
    const request = new Request("http://localhost/api/auth/get-session", {
      signal: caller.signal,
    });
    let completed = false;
    const result = auth.handler(request).then(
      () => {
        completed = true;
        return "success";
      },
      () => {
        completed = true;
        return "interrupted";
      },
    );
    yield* Deferred.await(started);
    caller.abort();
    expect(received).toBe(request);
    expect(received?.signal.aborted).toBe(true);
    expect(completed).toBe(false);
    expect(events).toEqual([]);
    yield* Deferred.succeed(finish, undefined);
    expect(yield* Effect.promise(() => result)).toBe("interrupted");
    expect(events).toEqual(["native settled"]);
  }).pipe(Effect.scoped),
);
