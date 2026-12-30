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

test("only the newest reasons are remembered, so a new one is always reported", async () => {
  const reports: string[] = [];
  const program = Effect.gen(function* () {
    const reported = yield* reportingNewReasons(String, (reason: string) =>
      Effect.sync(() => {
        reports.push(reason);
      }),
    );
    for (let id = 0; id < 30; id += 1) {
      yield* Effect.ignore(reported(Effect.fail(`run ${id}`)));
    }

    yield* Effect.ignore(reported(Effect.fail("run 29")));
    yield* Effect.ignore(reported(Effect.fail("run 0")));
  });
  await Effect.runPromise(program);

  expect(reports).toHaveLength(31);
  expect(reports.at(-1)).toBe("run 0");
});
