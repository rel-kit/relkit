/** Checks scaffold metadata and selected capability dependencies against the maintained catalog. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  resolveProjectDependencies,
  SCAFFOLD_DEPENDENCIES,
} from "../../packages/cli/src/scaffolding/index.ts";

const OWNERS = {
  "@relkit/better-auth": "packages/better-auth/package.json",
  "@relkit/inngest": "integrations/packages/inngest/package.json",
  "@relkit/inspector": "packages/inspector/package.json",
  "@relkit/langchain": "integrations/packages/langchain/package.json",
  "@relkit/postgres": "integrations/packages/postgres/package.json",
  "@relkit/mysql": "integrations/packages/mysql/package.json",
  "@relkit/mongodb": "integrations/packages/mongodb/package.json",
  "@relkit/ai-sdk": "integrations/packages/ai-sdk/package.json",
  "@relkit/redis": "integrations/packages/redis/package.json",
  "@relkit/s3": "integrations/packages/s3/package.json",
  "@relkit/resend": "integrations/packages/resend/package.json",
  "@relkit/usesend": "integrations/packages/usesend/package.json",
  "@relkit/ses": "integrations/packages/ses/package.json",
  "@relkit/fcm": "integrations/packages/fcm/package.json",
  "@relkit/onesignal": "integrations/packages/onesignal/package.json",
  "@relkit/trigger": "integrations/packages/trigger/package.json",
  "better-auth": "packages/better-auth/package.json",
  "@langchain/core": "integrations/packages/langchain/package.json",
  "@langchain/langgraph": "integrations/packages/langchain/package.json",
  langchain: "integrations/packages/langchain/package.json",
  langsmith: "integrations/packages/langchain/package.json",
} as const;

test("keeps scaffold dependency versions aligned with owning manifests", async () => {
  for (const [name, dependency] of Object.entries(SCAFFOLD_DEPENDENCIES)) {
    const path = join(import.meta.dir, "../..", OWNERS[name as keyof typeof OWNERS]);
    const manifest = JSON.parse(await readFile(path, "utf8"));
    const actual =
      manifest.name === name
        ? manifest.version
        : (
            await resolveProjectDependencies(dirname(path), {
              [name]: manifest.dependencies?.[name] ?? manifest.devDependencies?.[name],
            })
          )[name];
    expect(actual, `${name} in ${OWNERS[name as keyof typeof OWNERS]}`).toBe(dependency.version);
  }
});
