/**
 * A project that protects its internal endpoints (`RELKIT_INTERNAL_ENDPOINT_TOKEN`) still starts in
 * `relkit dev`: verification sends that candidate's token, read from a dotenv file or the session.
 */
import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { cliPromise } from "../../src/cli-errors.js";
import { CliDevSupervisor, devSupervisorLayer } from "../../src/services/dev-supervisor.service.js";

/** Answers "not ready", so verification ends at its timeout. */
const SERVER =
  "Bun.serve({port:Number(process.env.PORT),hostname:process.env.RELKIT_HOSTNAME,fetch:()=>Response.json({},{status:503})});";

/** Verifies a candidate that is never ready. @returns The authorization each probe carried. */
const probes = (files: Record<string, string>, environment: Record<string, string>) =>
  Effect.runPromise(
    Effect.scoped(
      Effect.gen(function* () {
        const root = yield* Effect.acquireRelease(
          cliPromise("test.root", () => mkdtemp(join(tmpdir(), "relkit-probe-token-"))),
          (path) => cliPromise("test.remove", () => rm(path, { recursive: true, force: true })),
        );
        yield* cliPromise("test.files", () =>
          Promise.all(
            Object.entries(files).map(([name, text]) => writeFile(join(root, name), text)),
          ),
        );
        const sdk = yield* CliDevSupervisor;
        const candidate = yield* Effect.acquireRelease(
          sdk.start({
            projectRoot: root,
            token: { sourceToken: 1, generationToken: 1 },
            environment,
            compile: async ({ outputDirectory }) => {
              await writeFile(join(outputDirectory, "server.js"), SERVER);
              return { entrypoint: "server.js" };
            },
          }),
          (started) => sdk.dispose(started),
        );
        let seen: readonly (string | null)[] = [];
        yield* sdk
          .verify({
            candidate,
            activationFingerprint: {
              graphHash: "sha256:graph",
              manifestHash: "sha256:manifest",
              runtimeIntegrationsPlanHash: "sha256:runtime-integrations",
            },
            healthTimeoutMs: 1_500,
            fetch: (async (input, init) => {
              seen = [...seen, new Headers(init?.headers).get("authorization")];
              return fetch(input, init);
            }) as typeof fetch,
          })
          .pipe(Effect.ignore);
        return seen;
      }),
    ).pipe(Effect.provide(devSupervisorLayer)),
  );

test("verification sends the token of a dotenv file, and of the session before it", async () => {
  const fromFile = await probes({ ".env": "RELKIT_INTERNAL_ENDPOINT_TOKEN=from-file\n" }, {});
  expect(fromFile.length).toBeGreaterThan(0);
  expect(new Set(fromFile)).toEqual(new Set(["Bearer from-file"]));
  const fromSession = await probes(
    { ".env": "RELKIT_INTERNAL_ENDPOINT_TOKEN=from-file\n" },
    { RELKIT_INTERNAL_ENDPOINT_TOKEN: "from-session" },
  );
  expect(new Set(fromSession)).toEqual(new Set(["Bearer from-session"]));
}, 30_000);

test("verification sends no credentials without a token", async () => {
  expect(new Set(await probes({}, {}))).toEqual(new Set([null]));
}, 30_000);
