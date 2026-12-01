/**
 * A native call of the consumer inspection that never settles can no longer hold a run open: the
 * caller's timeout interrupts it, and on its own it fails after its step limit, naming the call.
 */
import { expect, test } from "bun:test";
import { Effect } from "effect";
import { inspectionNative } from "../../scripts/consumer-installation-native.ts";

const never = () => new Promise<never>(() => {});

test("a caller's timeout ends a call that never settles", async () => {
  const started = Date.now();
  const outcome = await Effect.runPromise(
    inspectionNative("package.stat", never, "/consumer/node_modules/a/index.js").pipe(
      Effect.timeout("100 millis"),
      Effect.match({ onFailure: (error) => error._tag, onSuccess: () => "settled" }),
    ),
  );
  expect(outcome).toBe("TimeoutError");
  expect(Date.now() - started).toBeLessThan(2_000);
});

test("a call past its step limit fails and names the call and its path", async () => {
  const failure = await Effect.runPromise(
    Effect.flip(
      inspectionNative("package.entries", never, "/consumer/node_modules/a", {
        slowMs: 20,
        failMs: 60,
      }),
    ),
  );
  expect(failure.operation).toBe("package.entries");
  expect(failure.message).toBe(
    "Consumer inspection step did not settle within 60 ms: package.entries /consumer/node_modules/a",
  );
});

test("a call that settles returns its value", async () => {
  expect(await Effect.runPromise(inspectionNative("manifest.read", async () => "{}"))).toBe("{}");
});
