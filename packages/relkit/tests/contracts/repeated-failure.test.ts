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
