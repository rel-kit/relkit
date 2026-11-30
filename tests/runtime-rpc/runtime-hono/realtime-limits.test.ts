/**
 * Finding F1: a realtime limit is answered as the agent endpoints answer theirs, 429 for a
 * principal's limit and 503 for the capacity of the application or the provider. The provider
 * here rejects exactly as the local and Redis providers do: a `LocalRealtimeError` carrying
 * `REALTIME_PROVIDER_OVERLOADED`, or an `Error` whose message is `PRESENCE_CAPACITY_EXCEEDED`.
 */
import { afterEach, expect, test } from "vitest";
import type { RealtimeProvider } from "relkit/realtime/provider";
import { accessApplication } from "./realtime-access.fixture.js";

type Application = Awaited<ReturnType<typeof accessApplication>>;
const opened: Application[] = [];
afterEach(async () => {
  await Promise.all(opened.splice(0).map((application) => application.close()));
});

const overloaded = (code: string) =>
  Object.assign(new Error(`${code} from the provider`), { code });
const answers = {
  "the provider's capacity": () => overloaded("REALTIME_PROVIDER_OVERLOADED"),
  "the presence capacity": () => new Error("PRESENCE_CAPACITY_EXCEEDED"),
  "a principal's limit": () => overloaded("REALTIME_PRINCIPAL_OVERLOADED"),
};
const expected = {
  "the provider's capacity": { code: "REALTIME_PROVIDER_OVERLOADED", status: 503 },
  "the presence capacity": { code: "REALTIME_PROVIDER_OVERLOADED", status: 503 },
  "a principal's limit": { code: "REALTIME_PRINCIPAL_OVERLOADED", status: 429 },
};
type Limit = keyof typeof answers;
const limits = Object.keys(answers) as Limit[];

async function start(wrap: (provider: RealtimeProvider) => RealtimeProvider) {
  const application = await accessApplication({ wrap });
  opened.push(application);
  return application;
}

test.each(limits)("a subscription refused by %s is answered with its status", async (limit) => {
  const application = await start((provider) => ({
    ...provider,
    acquirePresence: async () => {
      throw answers[limit]();
    },
  }));
  const stream = await application.client()["relkit.realtime.subscribe"]({
    channel: "orders.updates",
    params: { id: "one" },
  });
  await expect(stream[Symbol.asyncIterator]().next()).rejects.toMatchObject(expected[limit]);
});

test.each(limits)("a presence read refused by %s is answered with its status", async (limit) => {
  const application = await start((provider) => ({
    ...provider,
    readPresence: async () => {
      throw answers[limit]();
    },
  }));
  await expect(
    application.client()["relkit.realtime.presence"]({
      channel: "orders.updates",
      params: { id: "one" },
    }),
  ).rejects.toMatchObject(expected[limit]);
});

test("a provider failure that is not a limit stays an internal error", async () => {
  const application = await start((provider) => ({
    ...provider,
    readPresence: async () => {
      throw new Error("connection reset");
    },
  }));
  await expect(
    application.client()["relkit.realtime.presence"]({
      channel: "orders.updates",
      params: { id: "one" },
    }),
  ).rejects.toMatchObject({ status: 500 });
});
