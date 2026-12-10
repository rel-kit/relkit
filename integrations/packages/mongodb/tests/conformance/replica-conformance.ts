/**
 * Read-your-writes on a real MongoDB primary and secondary (Labs), for one runtime: run it
 * with `bun` and with `node --experimental-strip-types` on Node 22 and Node 24, with
 * `RELKIT_TEST_DOCKER=1`. It imports the built packages. Each "request" carries the causal token the
 * way the generated server does: in from the `relkit_causal` cookie, out in the response's
 * `set-cookie`. While the secondary stops applying the oplog, a read in the request after a write returns
 * the written row from the primary, and a read without the token does not see it on the replica;
 * once the replica has replayed the write, the read goes to the replica; and a bounded wait waits
 * for the replica instead of reading from the primary.
 */
import { strict as assert } from "node:assert";
import { defineDatabase, defineEntity } from "relkit/database";
import {
  activateDatabaseService,
  causalKeys,
  requestCausalPositions,
  runDatabaseInvocation,
  withCausalToken,
} from "relkit/database/server";
import { startReplicaPair } from "../replica-harness.ts";

const runtime =
  typeof process.versions.bun === "string"
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
const Note = defineEntity("Note", (t) => ({ id: t.id("objectId"), text: t.string() }));
const service = defineDatabase({ entities: { notes: Note } });
type Notes = { notes: { [method: string]: (...args: any[]) => Promise<any> } };

const pair = await startReplicaPair();
if (pair === undefined) {
  console.log(`mongodb replicas: skipped on ${runtime}; set RELKIT_TEST_DOCKER=1`);
  process.exit(0);
}
const open = (replicaWaitMs: number) =>
  activateDatabaseService(service, {
    connection: {
      entry: "default",
      adapterId: "mongo",
      url: pair.primary,
      replicas: [pair.replica],
      replicaWaitMs,
    },
    mongoDriver: () => import("@relkit/mongodb/database"),
  });
const active = await open(0);
const waiting = await open(3_000);
try {
  await active.createSchema();

  // One server: the process's own key signs and checks the token.
  const keys = await causalKeys();

  /** Runs one request: the token comes in on the cookie and goes out on `set-cookie`. */
  const request = async <Value>(
    access: "read" | "write",
    cookie: string | undefined,
    handler: (db: Notes) => Promise<Value>,
    activation = active,
  ) => {
    const incoming = new Request("http://app.test/notes", {
      headers: cookie === undefined ? {} : { cookie },
    });
    let positions = await requestCausalPositions(incoming, keys);
    let changed = false;
    const value = await runDatabaseInvocation(
      new Map([["main", activation]]) as never,
      {
        routing: {
          access,
          positions,
          record: (entry, position) => {
            positions = { ...positions, [entry]: position };
            changed = true;
          },
        },
      },
      (invocation) => handler(invocation.database("main") as unknown as Notes),
    );
    const response = changed
      ? await withCausalToken(new Response(), positions, incoming, keys)
      : undefined;
    return { value, cookie: response?.headers.get("set-cookie")?.split(";")[0] ?? cookie };
  };
  const onReplica = async (id: string) => {
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline) {
      const found = await request("read", undefined, (db) =>
        db.notes.findOne({ where: { id } }),
      ).catch(() => ({ value: null }));
      if (found.value !== null) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("the replica did not catch up");
  };

  // The table reaches the replica before replay is paused.
  for (let tries = 0; ; tries += 1) {
    const counted = await request("read", undefined, (db) => db.notes.count()).catch(() => null);
    if (counted !== null) break;
    if (tries > 300) throw new Error("the replica never had the table");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  await pair.pause();
  const write = await request("write", undefined, (db) =>
    db.notes.insert({ data: { text: "first" } }),
  );
  assert.ok(write.cookie?.startsWith("relkit_causal=v1."), "the write returns a causal token");
  const id = write.value.id as string;
  const stale = await request("read", undefined, (db) => db.notes.findOne({ where: { id } }));
  assert.equal(stale.value, null, "without the token the lagging replica answers");
  const fresh = await request("read", write.cookie, (db) => db.notes.findOne({ where: { id } }));
  assert.equal(fresh.value?.text, "first", "with the token the primary answers");

  await pair.resume();
  await onReplica(id);
  await pair.pause();
  // The secondary's fetch already in flight may still deliver: a canary that stays unseen proves
  // the pause holds.
  for (let tries = 0; ; tries += 1) {
    const canary = await active.context.notes.insert({ data: { text: "canary" } });
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    const seen = await request("read", undefined, (db) =>
      db.notes.findOne({ where: { id: canary.id } }),
    );
    if (seen.value === null) break;
    if (tries > 5) throw new Error("the secondary did not pause");
  }
  // Written without a token: on the primary only, while replication is paused.
  const second = await active.context.notes.insert({ data: { text: "second" } });
  const caughtUp = await request("read", write.cookie, (db) => db.notes.findMany());
  const texts = caughtUp.value.map((row: { text: string }) => row.text);
  assert.ok(texts.includes("first"), "the caught-up replica has the token's write");
  assert.ok(!texts.includes("second"), "the caught-up replica answers, not the primary");

  // A bounded wait: the replica replays within the wait, so the read waits for it.
  const late = await request(
    "write",
    undefined,
    (db) => db.notes.insert({ data: { text: "late" } }),
    waiting,
  );
  setTimeout(() => void pair.resume(), 400);
  const started = Date.now();
  const waited = await request(
    "read",
    late.cookie,
    (db) => db.notes.findOne({ where: { id: late.value.id } }),
    waiting,
  );
  assert.equal(waited.value?.text, "late");
  assert.ok(Date.now() - started >= 300, "the read waited for the replica");
  await onReplica(second.id as string);
  console.log(`mongodb replicas: pass on ${runtime}`);
} finally {
  await waiting.close();
  await active.close();
  await pair.close();
}
