/** Exercises native agent interruption schema effect behavior through the integration owner, preserving the original assertions and scoped test fixtures. */

import { Effect } from "effect";
import { expect, test } from "vitest";
import {
  hitlResponseSchema,
  hitlResponseSchemaEffect,
  isDecisionEffect,
  isHitlRequestEffect,
  isRecordEffect,
  publicHitlRequestEffect,
} from "../src/native-agent-interruption-schema.js";

const request = {
  actionRequests: [{ name: "pay", args: { amount: 1 }, secret: "hidden" }],
  reviewConfigs: [{ actionName: "pay", allowedDecisions: ["approve", "reject"] as const }],
};

test("native HITL schema Effects project only public fields", () => {
  expect(Effect.runSync(isHitlRequestEffect(request))).toBe(true);
  expect(Effect.runSync(isDecisionEffect("approve"))).toBe(true);
  expect(Effect.runSync(isRecordEffect([]))).toBe(false);
  expect(Effect.runSync(publicHitlRequestEffect(request)).actionRequests[0]).toEqual({
    name: "pay",
    args: { amount: 1 },
  });
  expect(Effect.runSync(hitlResponseSchemaEffect(request.reviewConfigs))).toEqual(
    hitlResponseSchema(request.reviewConfigs),
  );
});

test("the response schema of a respond decision requires its message", () => {
  const configs = [{ actionName: "pay", allowedDecisions: ["respond"] as const }];
  expect(Effect.runSync(isDecisionEffect("respond"))).toBe(true);
  expect(
    Effect.runSync(
      isHitlRequestEffect({ actionRequests: [{ name: "pay", args: {} }], reviewConfigs: configs }),
    ),
  ).toBe(true);
  expect(hitlResponseSchema(configs)).toMatchObject({
    properties: {
      decisions: {
        prefixItems: [
          {
            oneOf: [
              {
                properties: { type: { const: "respond" }, message: { type: "string" } },
                required: ["type", "message"],
              },
            ],
          },
        ],
      },
    },
  });
});
