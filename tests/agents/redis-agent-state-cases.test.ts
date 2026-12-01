/**
 * Runs the scenarios of the local agent-state provider (`packages/relkit/tests/providers-local/
 * agent-state`) against the Redis provider: every provider the scenarios create, including the one
 * a "restart" creates over the same state, is a Redis provider on a profile named after the
 * scenario's state root. Redis is a Docker container with RELKIT_TEST_DOCKER=1, or the server at
 * REDIS_URL; without either the scenarios are skipped.
 */
import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, test, vi } from "vitest";
import { createRedisAgentStateProvider } from "../../integrations/packages/redis/src/runtime/agent-state-provider.js";

const IMAGE =
  "redis:7.4.2-alpine@sha256:02419de7eddf55aa5bcf49efb74e88fa8d931b4d77c07eff8a6b2144472b6952";
const docker = process.env.RELKIT_TEST_DOCKER === "1";
const external = process.env.REDIS_URL;
const enabled = docker || external !== undefined;
const redis = vi.hoisted(() => ({
  url: "",
  open: [] as { close(): Promise<void> }[],
}));
let container = "";

vi.mock(
  "../../packages/relkit/src/providers-local/agent-state/provider.js",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    createLocalAgentStateProvider: (root: string) => {
      const provider = createRedisAgentStateProvider({ url: redis.url, profile: root });
      redis.open.push(provider);
      return provider;
    },
  }),
);

beforeAll(async () => {
  if (!enabled) return;
  if (external !== undefined) {
    redis.url = external;
    return;
  }
  container = command("docker", ["run", "--detach", "--rm", "-p", "127.0.0.1::6379", IMAGE]);
  const port = command("docker", ["port", container, "6379/tcp"]).split(":").at(-1);
  redis.url = `redis://127.0.0.1:${port}`;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ping = spawnSync("docker", ["exec", container, "redis-cli", "ping"], {
      encoding: "utf8",
    });
    if (ping.stdout.trim() === "PONG") return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Redis did not start");
}, 120_000);

afterAll(async () => {
  await Promise.all(redis.open.splice(0).map((provider) => provider.close()));
  if (container !== "") spawnSync("docker", ["stop", container]);
});

if (enabled) await import("../../packages/relkit/tests/providers-local/agent-state.test.js");
else test.skip("local agent-state scenarios on Redis need RELKIT_TEST_DOCKER=1 or REDIS_URL");

/**
 * Runs one command and returns its trimmed output.
 * @param executable - Program. @param args - Arguments. @returns Standard output.
 */
function command(executable: string, args: readonly string[]): string {
  const result = spawnSync(executable, [...args], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`${executable} ${args.join(" ")}: ${result.stderr}`);
  return result.stdout.trim();
}
