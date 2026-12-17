/**
 * Verifies where provider readiness durations appear: a server running in development lists them
 * (`providerReadiness`) in its readiness response, which `relkit dev --timings` reads; a production
 * server's readiness response has no durations.
 */
import { afterEach, beforeEach, expect, test } from "bun:test";
import { buildProject } from "../../src/commands/build.js";
import { startProject } from "../../src/commands/start.js";
import {
  copyProject,
  registerCommandCleanup,
} from "../../../../tests/fixtures/cli/commands-core-fixture.js";

registerCommandCleanup();

const saved = { NODE_ENV: process.env.NODE_ENV, RELKIT_ENV: process.env.RELKIT_ENV };
beforeEach(() => {
  delete process.env.NODE_ENV;
  delete process.env.RELKIT_ENV;
});
afterEach(() => {
  for (const [name, value] of Object.entries(saved))
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
});

/**
 * Builds the minimal fixture, starts it and reads its readiness response.
 * @param environment - Variables for the server process.
 * @returns The parsed readiness body.
 */
async function readiness(environment: Record<string, string>): Promise<Record<string, unknown>> {
  const root = await copyProject("tests/compiler/fixtures/valid-minimal");
  await buildProject({ projectRoot: root });
  const started = await startProject({
    projectRoot: root,
    port: 0,
    healthTimeoutMs: 5_000,
    environment,
  });
  try {
    const response = await fetch(
      `http://${started.hostname}:${started.port}/_relkit/v1/health/ready`,
    );
    return (await response.json()) as Record<string, unknown>;
  } finally {
    await started.stop();
  }
}

test("a development server lists provider readiness durations", async () => {
  expect(await readiness({ RELKIT_ENV: "development" })).toMatchObject({
    status: "ready",
    providerReadiness: [],
  });
});

test("a production server's readiness response has no durations", async () => {
  const body = await readiness({});
  expect(body).toMatchObject({ status: "ready" });
  expect(body).not.toHaveProperty("providerReadiness");
});
