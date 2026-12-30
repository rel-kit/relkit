/** The failure handling every built server carries, run as the server runs it. */
import { expect, test } from "bun:test";
import * as failures from "relkit/diagnostics/failure";
import {
  SERVER_FAILURE_HELPER_SOURCE,
  SERVER_FAILURE_SOURCE,
} from "../../src/commands/build-server-failure.js";
import { SERVER_DATABASE_SOURCE } from "../../src/commands/build-server-database.js";
import { serverShutdownSource } from "../../src/commands/build-server-shutdown.js";

interface LoggedRecord {
  readonly message: string;
  readonly fields: { readonly code: string; readonly failure: failures.Failure };
}

/** What the emitted code reads from the server around it. */
interface Surroundings {
  readonly embedded?: boolean;
  readonly generationToken?: number;
  readonly shutdown?: () => Promise<void>;
  readonly globals?: Record<string, unknown>;
}

/** Evaluates emitted code between stand-ins for the server's own names. */
async function emitted(source: string, names: string, input: Surroundings = {}) {
  const records: LoggedRecord[] = [];
  const exits: number[] = [];
  const surroundings = {
    ...failures,
    relkitMode: { embedded: input.embedded ?? false },
    generationToken: input.generationToken,
    environment: "production",
    generationId: "generation.runtime",
    graphHash: "sha256:0",
    telemetry: undefined,
    stdoutJsonSink: { write: (record: LoggedRecord) => records.push(record) },
    runtimeOwner: {
      shutdown: input.shutdown ?? (async () => undefined),
      cleanup: async () => undefined,
      setReady: () => undefined,
    },
    process: {
      env: {},
      listenerCount: () => 0,
      once: () => undefined,
      stdout: { end: (ended: () => void) => ended() },
      exit: (code: number) => exits.push(code),
    },
    ...input.globals,
  };
  const body = `${SERVER_FAILURE_HELPER_SOURCE}${SERVER_FAILURE_SOURCE}${source}\nreturn { ${names} };`;
  const evaluated = new Function(...Object.keys(surroundings), body)(
    ...Object.values(surroundings),
  );

  return { ...evaluated, records, exits };
}

const broken = async () => {
  throw new Error("the pool did not close");
};

test("a failing shutdown does not replace the error that stopped the start", async () => {
  const { failStart, records, exits } = await emitted("", "failStart", { shutdown: broken });

  await failStart(new Error("no luck"));

  expect(records.map(({ fields }: LoggedRecord) => fields.failure.message)).toEqual([
    "no luck",
    "the pool did not close",
  ]);
  expect(records[0].fields.code).toBe("RELKIT_APP_START_FAILED");
  expect(exits).toEqual([1]);
});

test("a failure is written when the application captures no logs", async () => {
  const { failStart, records } = await emitted("", "failStart", {
    globals: { telemetry: { collect: () => undefined } },
  });

  await failStart(new Error("no luck"));

  expect(records.map(({ fields }: LoggedRecord) => fields.failure.message)).toEqual(["no luck"]);
});

test("a tracker that only watches receives the error too", async () => {
  const { failStart, exits } = await emitted("", "failStart", {
    globals: {
      process: {
        env: {},
        listenerCount: (name: string) => (name === "uncaughtExceptionMonitor" ? 1 : 0),
      },
    },
  });
  const error = new Error("no luck");

  await expect(failStart(error)).rejects.toBe(error);
  expect(exits).toEqual([]);
});

test("relkit dev and an embedded handle receive the error itself", async () => {
  for (const input of [{ embedded: true }, { generationToken: 4 }]) {
    const { failStart, records, exits } = await emitted("", "failStart", {
      ...input,
      shutdown: broken,
    });
    const error = new Error("no luck");

    await expect(failStart(error)).rejects.toBe(error);
    expect(records.map(({ message }: LoggedRecord) => message)).toEqual(["Runtime cleanup failed"]);
    expect(exits).toEqual([]);
  }
});

test("an error a resource already logged is not logged twice", async () => {
  const { failStart, recordRuntimeFailure, records } = await emitted(
    "",
    "failStart, recordRuntimeFailure",
  );
  const error = new Error("no luck");

  recordRuntimeFailure("runtime.telemetry", "Telemetry startup failed", error, "direct");
  await failStart(error);

  expect(records).toHaveLength(1);
});

test("a native code or an error name is never the code of a record", async () => {
  const { recordRuntimeFailure, records } = await emitted("", "recordRuntimeFailure");

  recordRuntimeFailure(
    "runtime.provider",
    "Provider startup failed",
    Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
      syscall: "connect",
      address: "127.0.0.1",
      port: 5432,
    }),
    "direct",
  );
  recordRuntimeFailure("runtime.lifecycle", "Runtime failed", new TypeError("x"), "direct");

  expect(records.map(({ fields }: LoggedRecord) => fields.code)).toEqual([
    "RELKIT_CONNECTION_FAILED",
    "RELKIT_UNEXPECTED_DEFECT",
  ]);
  expect(records[0].fields.failure).toMatchObject({
    message: "Could not connect to 127.0.0.1:5432.",
    found: "ECONNREFUSED",
  });
});

test("the issues of imports are causes, not lines of text", async () => {
  const { issuesError } = await emitted("", "issuesError");
  const issues = [
    { code: "RELKIT_IMPORT_A", message: "payments needs a database." },
    { code: "RELKIT_IMPORT_B", message: "payments needs a cache." },
  ];

  const error = issuesError(issues);

  expect(error).toMatchObject({ code: "RELKIT_IMPORT_A", failure: { causes: issues } });
  expect(error.message).not.toContain("RELKIT_");
});

test("a shutdown that fails is logged and ends the process with status 1", async () => {
  const { shutdown, records, exits } = await emitted(serverShutdownSource(""), "shutdown", {
    shutdown: broken,
    globals: { spanRuntime: { close: () => undefined }, server: { stop: async () => undefined } },
  });

  await shutdown();

  expect(records[0]).toMatchObject({
    message: "Runtime shutdown failed",
    fields: { failure: { message: "the pool did not close" } },
  });
  expect(exits).toEqual([1]);
});

test("a migration log that cannot be read says why", async () => {
  const { relkitMigrationsReady, records } = await emitted(
    SERVER_DATABASE_SOURCE,
    "relkitMigrationsReady",
    {
      globals: {
        telemetry: { collect: (record: LoggedRecord) => record },
        otherDatabaseStartups: [],
        databaseNode: { id: "services.store" },
        runtimeManifest: {},
        relkitDatabase: {
          checkMigrations: async () => {
            throw new Error("permission denied for table, password=hunter22");
          },
        },
      },
    },
  );

  await relkitMigrationsReady({ bind: () => undefined });

  expect(records).toHaveLength(1);
  expect(records[0].fields.failure).toMatchObject({
    code: "RELKIT_DB_MIGRATE_FAILED",
    causes: [{ message: "permission denied for table, password=***" }],
  });
});
