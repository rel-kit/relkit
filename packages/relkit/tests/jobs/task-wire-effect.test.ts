import { expect, test } from "vitest";
import { s } from "../../src/schema/index.js";
import { Effect, Layer, Result } from "effect";
import {
  decodeJobWireEffect,
  encodeTaskInputEffect,
  TaskWireFailure,
  validateCanonicalInputEffect,
  validateTaskOutputEffect,
} from "../../src/jobs/task-wire.ts";
import { JobsTelemetry } from "../../src/jobs/jobs-observability.ts";
test("Effect wire codec and validators expose typed failures and telemetry", async () => {
  const seen: string[] = [];
  const layer = Layer.succeed(
    JobsTelemetry,
    JobsTelemetry.of({
      observe: (operation, effect) => {
        seen.push(operation);
        return effect;
      },
    }),
  );
  const envelope = Effect.runSync(Effect.provide(encodeTaskInputEffect({ id: 1 }), layer));
  expect(Effect.runSync(Effect.provide(decodeJobWireEffect(envelope), layer))).toEqual({ id: 1 });
  const output = await Effect.runPromise(
    Effect.provide(validateTaskOutputEffect(s.string(), "done"), layer),
  );
  expect(output.wire).toMatchObject({ kind: "json", value: "done" });
  const invalid = await Effect.runPromise(
    Effect.result(
      Effect.provide(
        validateCanonicalInputEffect(
          s.number(),
          7,
          s.number().transform((value) => value + 1),
        ),
        layer,
      ),
    ),
  );
  expect(Result.isFailure(invalid)).toBe(true);
  if (Result.isFailure(invalid)) {
    expect(invalid.failure).toBeInstanceOf(TaskWireFailure);
    expect(invalid.failure.code).toBe("RELKIT_TASK_INPUT_WIRE_NON_IDENTITY");
  }
  expect(seen).toEqual([
    "taskWire.encodeInput",
    "taskWire.decodeJob",
    "taskWire.validateOutput",
    "taskWire.validateCanonicalInput",
  ]);
});
