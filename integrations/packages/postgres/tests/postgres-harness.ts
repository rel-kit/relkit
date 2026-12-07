/**
 * Supplies a real Postgres database to the backend tests. With
 * `RELKIT_TEST_POSTGRES_URL` (CI's service container) each suite gets a fresh
 * database on that server; with `RELKIT_TEST_DOCKER=1` a pinned Postgres
 * container is started for the suite; otherwise suites skip. `close()` drops
 * the database or removes the container. It talks to Postgres through
 * `@effect/sql-pg`, the client the backend itself uses, and starts Docker with
 * `node:child_process`, so one harness serves Bun and Node.
 */
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { PgClient } from "@effect/sql-pg";
import { Effect, ManagedRuntime, Redacted } from "effect";
import * as SqlClient from "effect/sql/SqlClient";

/** Postgres 16 with pgvector, as in the generated compose.yaml, so the vector suites run too. */
const IMAGE =
  "pgvector/pgvector:pg16@sha256:484e838076e04939d27d3e176e91c86eea96236126023be8d3059761122e579f";

/** One acquired test database. */
export interface TestPostgres {
  readonly url: string;
  readonly query: (
    text: string,
  ) => Promise<readonly Record<string, string | number | boolean | null>[]>;
  readonly close: () => Promise<void>;
}

/** True when a Postgres source is configured for this run. */
export const postgresAvailable =
  process.env.RELKIT_TEST_POSTGRES_URL !== undefined || process.env.RELKIT_TEST_DOCKER === "1";

/**
 * Creates a fresh database on the configured server or in a new container.
 * @returns The database, or undefined when no source is configured.
 */
export async function acquirePostgres(): Promise<TestPostgres | undefined> {
  const configured = process.env.RELKIT_TEST_POSTGRES_URL;
  if (configured !== undefined) return freshDatabase(configured, async () => undefined);
  if (process.env.RELKIT_TEST_DOCKER !== "1") return undefined;
  const container = await startContainer();
  return freshDatabase(container.url, container.remove);
}

/**
 * Creates a uniquely named database and returns a URL that points at it.
 * @param serverUrl - Admin URL of the server.
 * @param release - Cleanup run after the database is dropped.
 * @returns The test database.
 */
async function freshDatabase(
  serverUrl: string,
  release: () => Promise<void>,
): Promise<TestPostgres> {
  const name = `relkit_test_${randomUUID().replaceAll("-", "").slice(0, 16)}`;
  const admin = connect(serverUrl);
  await admin.query(`create database ${name}`);
  const url = new URL(serverUrl);
  url.pathname = `/${name}`;
  const client = connect(url.toString());
  return {
    url: url.toString(),
    query: client.query,
    close: async () => {
      await client.close();
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.close();
      await release();
    },
  };
}

/**
 * Opens a small `@effect/sql-pg` pool for unprepared statements.
 * @param url - Connection string.
 * @returns A query function and a close that releases the pool.
 */
function connect(url: string): Pick<TestPostgres, "query" | "close"> {
  const runtime = ManagedRuntime.make(
    PgClient.layer({
      url: Redacted.make(url),
      maxConnections: 2,
      applicationName: "relkit-postgres-test",
    }),
  );
  return {
    query: (text) =>
      runtime.runPromise(
        Effect.gen(function* () {
          const sql = yield* SqlClient.SqlClient;
          const rows = yield* sql.unsafe<Record<string, string | number | boolean | null>>(text);
          return [...rows];
        }),
      ),
    close: () => runtime.dispose(),
  };
}

/**
 * Starts a disposable Postgres container on a free local port.
 * @returns Its admin URL and a remover.
 */
async function startContainer(): Promise<{ url: string; remove: () => Promise<void> }> {
  const name = `relkit-postgres-test-${randomUUID().slice(0, 8)}`;
  const port = 20_000 + Math.floor(Math.random() * 20_000);
  await docker(
    ["run", "-d", "--rm", "--name", name, "-e", "POSTGRES_PASSWORD=relkit"].concat([
      "-p",
      `127.0.0.1:${port}:5432`,
      IMAGE,
    ]),
  );
  const remove = async () => void (await docker(["rm", "-f", name], true));
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    const ready = await docker(
      ["exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
      true,
    );
    if (ready.includes("accepting connections"))
      return { url: `postgres://postgres:relkit@127.0.0.1:${port}/postgres`, remove };
    await sleep(250);
  }
  await remove();
  throw new Error("Postgres container did not become ready");
}

/**
 * Runs a Docker CLI command.
 * @param args - Arguments.
 * @param tolerate - Return output instead of throwing on failure.
 * @returns Standard output.
 */
function docker(args: readonly string[], tolerate = false): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("docker", [...args], (error, stdout, stderr) => {
      if (error !== null && !tolerate)
        reject(new Error(`docker ${args[0]} failed: ${String(stderr).trim()}`));
      else resolve(String(stdout).trim());
    });
  });
}
