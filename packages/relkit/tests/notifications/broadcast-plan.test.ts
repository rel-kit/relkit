/** The audiences an entry can send a broadcast to (design D22), which is known only in the service. */
import { expect, test } from "vitest";
import { bindPushEntries } from "../../src/notifications/configured-push.js";
import { planBroadcast } from "../../src/notifications/service/broadcast-plan.js";

const settings = {};
const plan = (behavior: object) => () => {
  const adapter = { adapterId: "beacon", behavior: { value: { targets: "device", ...behavior } } };
  bindPushEntries(new Map([[{ settings }, "alerts"]]) as never, {
    push: { profiles: { default: { adapter } } },
    defaults: { push: "default" },
  });
  return planBroadcast({ notification: "orders.post", input: {} } as never, { group: "depot" }, {
    notification: { channels: { push: true } },
    props: {},
    settings,
  } as never);
};

test("an entry without audiences, or without groups, is named", () => {
  expect(plan({})).toThrow(/providers\.push\.default sends to none/u);
  expect(plan({ audiences: { maxBytes: 1_500 } })).toThrow(/providers\.push\.default keeps none/u);
});
