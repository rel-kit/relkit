/**
 * Read-your-writes through the generated server (Labs), on a real Postgres primary and streaming
 * replica: a write's response carries the causal token in the `relkit-causal-token` header and the
 * `relkit_causal` cookie; while replay is paused, the next request's read function returns the
 * written row with the cookie or the header and misses it without either; once the replica has
 * replayed the write, the read function is served by the replica. Needs `RELKIT_TEST_DOCKER=1`.
 */
import { afterAll, afterEach, expect, test } from "bun:test";
import { rm } from "node:fs/promises";
import { buildProject } from "../../packages/cli/src/commands/build.ts";
import { startProject } from "../../packages/cli/src/commands/start.ts";
import {
  startReplicaPair,
  type PostgresReplicaPair,
} from "../../integrations/packages/postgres/tests/replica-harness.ts";
import { roots } from "../container/lifecycle.fixture.ts";
import { replicaProject } from "./database-replicas.fixture.ts";

let pair: PostgresReplicaPair | undefined;
afterEach(async () => {
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true });
});
// Stopping the two containers takes longer than the default hook limit of 5 s.
afterAll(async () => pair?.close(), 120_000);

test.skipIf(process.env.RELKIT_TEST_DOCKER !== "1")(
  "a read in the request after a write sees it while the replica lags",
  async () => {
    pair = (await startReplicaPair())!;
    await pair.query("create table notes (id serial primary key, text varchar(255) not null)");
    const root = await replicaProject();
    expect((await buildProject({ projectRoot: root })).ok).toBe(true);
    const started = await startProject({
      projectRoot: root,
      port: 0,
      healthTimeoutMs: 30_000,
      environment: {
        NODE_ENV: "production",
        DATABASE_URL: pair.primary,
        MAIN_REPLICA_URL: pair.replica,
        // Production refuses replicas without the key that signs the causal token.
        RELKIT_CAUSAL_SECRET: "a-secret-shared-by-every-server-of-the-test",
        RELKIT_WORKER_ROLE: "api",
      },
    });
    const origin = `http://127.0.0.1:${started.port}`;
    const call = async (path: string, body: object, headers: Record<string, string> = {}) => {
      const response = await fetch(`${origin}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin, ...headers },
        body: JSON.stringify(body),
      });
      return {
        status: response.status,
        body: (await response.json()) as Record<string, unknown>,
        token: response.headers.get("relkit-causal-token"),
        cookie: response.headers.get("set-cookie")?.split(";")[0],
      };
    };
    try {
      // The table reaches the replica before replay is paused.
      for (let tries = 0; (await call("/notes/list", {})).status !== 200; tries += 1) {
        if (tries > 100) throw new Error("the replica never had the table");
        await Bun.sleep(100);
      }
      await pair.pause();
      const added = await call("/notes", { text: "first" });
      expect(added.status).toBe(200);
      expect(added.token).toStartWith("v1.");
      expect(added.cookie).toBe(`relkit_causal=${added.token}`);
      const id = added.body.id as number;

      expect((await call("/notes/get", { id })).body.text).toBeNull();
      expect((await call("/notes/get", { id }, { cookie: added.cookie! })).body.text).toBe("first");
      expect(
        (await call("/notes/get", { id }, { "relkit-causal-token": added.token! })).body.text,
      ).toBe("first");

      await pair.resume();
      for (let tries = 0; (await call("/notes/get", { id })).body.text !== "first"; tries += 1) {
        if (tries > 100) throw new Error("the replica did not catch up");
        await Bun.sleep(100);
      }
      await pair.pause();
      await pair.query("insert into notes (text) values ('second')");
      expect((await call("/notes/list", {}, { cookie: added.cookie! })).body.texts).toEqual([
        "first",
      ]);
      await pair.resume();
    } finally {
      await started.stop();
    }
  },
  120_000,
);
