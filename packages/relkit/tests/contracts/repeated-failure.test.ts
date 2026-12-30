/** Work that repeats reports each reason once per outage. */
import { expect, test } from "vitest";
import { Effect } from "effect";
import { reportingNewReasons } from "../../src/contracts/repeated-failure.js";

test("a reason is reported when it is new, and again after the work succeeded", async () => {
  const reports: string[] = [];
  const tries = ["refused", "refused", "denied", "denied", "refused", undefined, "denied"];
  const program = Effect.gen(function* () {
    const reported = yield* reportingNewReasons(String, (reason: string) =>
      Effect.sync(() => void reports.push(reason)),
    );
    for (const reason of tries) {
      yield* Effect.ignore(reported(reason === undefined ? Effect.void : Effect.fail(reason)));
    }
  });
  await Effect.runPromise(program);

  expect(reports).toEqual(["refused", "denied", "denied"]);
});

test("a report that throws leaves the failure of the work, which can be tried again", async () => {
  let tries = 0;
  const program = Effect.gen(function* () {
    const reported = yield* reportingNewReasons(String, () =>
      Effect.sync(() => {
        throw new Error("The log is closed.");
      }),
    );
    const work = Effect.suspend(() => ((tries += 1) < 3 ? Effect.fail("refused") : Effect.void));
    yield* reported(work).pipe(Effect.retry({ times: 5 }));
  });
  await Effect.runPromise(program);

  expect(tries).toBe(3);
});

test("a reason that is new on every try stops being reported", async () => {
  let reports = 0;
  const program = Effect.gen(function* () {
    const reported = yield* reportingNewReasons(String, () => Effect.sync(() => (reports += 1)));
    for (let id = 0; id < 100; id += 1) {
      yield* Effect.ignore(reported(Effect.fail(`run ${id}`)));
    }
  });
  await Effect.runPromise(program);

  expect(reports).toBe(20);
});
