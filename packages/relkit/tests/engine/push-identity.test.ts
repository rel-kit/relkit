/** The signature of an adapter that declares an identity (Labs, design D25), on the test clock. */
import { describe, expect, it } from "@effect/vitest";
import { Effect, Fiber } from "effect";
import { TestClock } from "effect/testing";
import { signedIdentity } from "../../src/engine/push-identity.js";
import type {
  PushContext,
  PushIdentity,
  PushProvider,
} from "../../src/notifications/provider.types.js";

const providerOf = (identify: NonNullable<PushProvider["identify"]>): PushProvider => ({
  send: () => Promise.reject(new Error("No push was expected.")),
  identify,
});
const IDENTITY: PushIdentity = { token: "proof-of-ada", expiresAt: new Date(600_000) };

describe("signedIdentity", () => {
  it.effect("gives what the adapter signed for the user", () =>
    Effect.gen(function* () {
      const asked: [string, string][] = [];
      const provider = providerOf(async (userId, { entry }) => {
        asked.push([userId, entry]);
        return IDENTITY;
      });
      expect(yield* signedIdentity("users", provider, "user-1")).toEqual(IDENTITY);
      expect(asked).toEqual([["user-1", "users"]]);
    }),
  );

  it.effect(
    "fails after ten seconds for an adapter that ignores its signal and never answers",
    () =>
      Effect.gen(function* () {
        const asked = Promise.withResolvers<PushContext>();
        const provider = providerOf((_, context) => {
          asked.resolve(context);
          return new Promise(() => {});
        });
        const signing = yield* Effect.forkChild(
          Effect.flip(signedIdentity("users", provider, "user-1")),
        );
        const { signal } = yield* Effect.promise(() => asked.promise);
        yield* TestClock.adjust("9 seconds");
        expect(signal.aborted).toBe(false);
        yield* TestClock.adjust("1 second");
        const { message } = yield* Fiber.join(signing);
        expect(message).toContain("providers.push.users could not sign the identity of a user");
        expect(message).toContain("within 10 seconds");
        expect(signal.aborted).toBe(true);
      }),
  );

  it.effect.each([
    ["throws", () => Promise.reject(new TypeError("Bad key: secret-key"))],
    ["gives an empty token", async () => ({ ...IDENTITY, token: "" })],
    ["gives no answer that can be read", async () => undefined as never],
  ] as const)("an adapter that %s is named without what it said", ([, identify]) =>
    Effect.gen(function* () {
      const { message } = yield* Effect.flip(
        signedIdentity("users", providerOf(identify), "user-1"),
      );
      expect(message).toContain("its adapter threw TypeError");
      expect(message).not.toContain("secret-key");
      expect(message).not.toContain("user-1");
    }),
  );
});
