/** Under Node, a program the launcher needs but cannot start gets a code. */
import { afterEach, expect, test, vi } from "vitest";
import { failureOf } from "../../src/diagnostics/failure/index.js";
import { launchBun } from "../../src/launcher/launch-bun.js";

afterEach(() => vi.unstubAllEnvs());

test.each([
  ["npx", "npm/11.0.0 node/v24", "RELKIT_PACKAGE_RUNNER_FAILED"],
  ["pnpm", "pnpm/11.0.0 node/v24", "RELKIT_PACKAGE_RUNNER_FAILED"],
  ["bun", "bun/1.4.5", "RELKIT_BUN_REQUIRED"],
])("a missing %s is named", async (name, agent, code) => {
  vi.stubEnv("PATH", "/nothing");
  vi.stubEnv("npm_config_user_agent", agent);
  const error = await launchBun({ runPackage: "create-relkit@1.0.0" }, []).catch(
    (cause: unknown) => cause,
  );
  expect(failureOf(error)).toMatchObject({ code, message: `${name} was not found on PATH.` });
});
