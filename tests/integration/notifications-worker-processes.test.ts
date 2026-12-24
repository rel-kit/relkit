/**
 * Two server processes on one Postgres database (Labs, design D8), with `RELKIT_TEST_POSTGRES_URL`:
 * each delivery is one call at the provider, whichever process makes it, and a process that is
 * stopped during its calls waits for their answers and claims nothing more.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { DIALECTS } from "./imported-service-dialects.ts";
import { PUSH_FILES } from "./notifications-push-app.ts";
import { eventually, startPushStub, type PushStub } from "./notifications-push-stub.ts";
import {
  notificationsServer,
  startBuilt,
  type NotificationsServer,
  type Running,
} from "./notifications-server-fixture.ts";

const postgres = DIALECTS.find(({ name }) => name === "postgres");

describe.if(postgres !== undefined)("two processes on one database", () => {
  let stub: PushStub;
  let first: NotificationsServer;
  let second: Running;
  beforeAll(async () => {
    stub = startPushStub();
    first = await notificationsServer(postgres!, { files: PUSH_FILES, env: stub.env });
    second = await startBuilt(first.root, first.environment);
  }, 300_000);
  afterAll(async () => {
    await second?.stop();
    await first?.stop();
    stub?.stop();
  });

  /** Sends to users whose devices the provider holds, so that each is one delivery. */
  const send = async (prefix: string, count: number) => {
    const to = Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
    const answer = await first.request("ada", "POST", "/place", { name: "herald", to });
    expect(answer.status, first.output().slice(-2_000)).toBe(200);
  };
  const states = async (prefix: string) =>
    Object.fromEntries(
      (
        await first.query(
          `select state, count(*) as n from alerts_deliveries where user_id like '${prefix}-%' group by state`,
        )
      ).map(({ state, n }) => [String(state), Number(n)]),
    );

  test("1,000 deliveries are 1,000 calls, made by both", async () => {
    stub.answerWith(async () => {
      await Bun.sleep(10);
      return { status: "accepted" };
    });
    await Promise.all([send("many", 500), send("more", 500)]);
    await eventually(
      async () => [await states("many"), await states("more")],
      ([many, more]) => many!["sent"] === 500 && more!["sent"] === 500,
      60,
    );
    expect(stub.calls).toHaveLength(1_000);
    expect(new Set(stub.calls.map((call) => call.idempotencyKey)).size).toBe(1_000);
    expect(new Set(stub.calls.map((call) => call.target.userId)).size).toBe(1_000);
    expect(new Set(stub.calls.map((call) => call.process)).size).toBe(2);
  }, 90_000);

  test("a stop during its calls waits for them, and the other process sends the rest", async () => {
    const answers = Promise.withResolvers<void>();
    stub.answerWith(async () => {
      await answers.promise;
      return { status: "accepted" };
    });
    await send("held", 50);
    // Ten calls each, and nothing claimed that no slot is free for.
    await eventually(
      () => stub.calls.length,
      (calls) => calls === 20,
    );
    expect(await states("held")).toEqual({ pending: 30, sending: 20 });

    let stopped = false;
    const stopping = second.stop().then(() => {
      stopped = true;
    });
    await Bun.sleep(1_500);
    expect(stopped).toBe(false);
    expect(stub.calls).toHaveLength(20);

    answers.resolve();
    await stopping;
    await eventually(
      () => states("held"),
      ({ sent }) => sent === 50,
    );
    expect(stub.calls).toHaveLength(50);
    expect(new Set(stub.calls.map((call) => call.idempotencyKey)).size).toBe(50);
    const rows = await first.query(
      "select max(attempts) as most from alerts_deliveries where user_id like 'held-%'",
    );
    expect(Number(rows[0]!["most"])).toBe(1);
  }, 90_000);
});
