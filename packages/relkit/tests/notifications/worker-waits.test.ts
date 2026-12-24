/** How long a delivery waits after a failed call (Labs, design D8), read from the function alone. */
import { expect, test } from "vitest";
import { changeAfter } from "../../src/notifications/worker/delivery-outcome.js";
import type { ClaimedDelivery } from "../../src/notifications/worker/delivery.types.js";
import { NOW, SECOND } from "./worker-fixture.js";

const waitAfter = (attempts: number, random: number) => {
  const delivery = { attempts, expiresAt: null } as ClaimedDelivery;
  const result = { status: "retry", reason: "busy" } as const;
  const change = changeAfter(result, { delivery, now: new Date(NOW), random });
  return "nextAt" in change ? (change.nextAt.getTime() - NOW) / SECOND : undefined;
};

test("each wait is longer than the last, and the sixth failure is the end", () => {
  const waits = [1, 2, 3, 4, 5, 6].map((attempts) => waitAfter(attempts, 0));
  expect(waits).toEqual([10, 60, 300, 1_800, 7_200, undefined]);
});

test("a wait is up to a fifth longer, so that pushes that failed together part", () => {
  expect([0, 0.5, 1].map((random) => waitAfter(2, random))).toEqual([60, 66, 72]);
});
