// Run by `bun` and by `node` directly: `createTestApplication` loads a checked TypeScript project, with
// its generated registry, its `.js` specifiers and its path alias, and serves its routes in memory.
import { strict as assert } from "node:assert";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createTestApplication } from "@relkit/testing";
import { defineApp, defineEnv } from "relkit/config";

const cli = fileURLToPath(new URL("../../../packages/cli/dist/bin.js", import.meta.url));
const parent = fileURLToPath(new URL("../.relkit/", import.meta.url));
const files = {
  "package.json": JSON.stringify({ name: "test-application", private: true, type: "module" }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      ...{ target: "ES2022", module: "ESNext", moduleResolution: "Bundler", strict: true },
      ...{ noEmit: true, skipLibCheck: true, types: [], paths: { "@app/*": ["./src/*"] } },
    },
    files: [".relkit/generated/route-module-checks.ts", ".relkit/generated/context-registry.d.ts"],
    include: ["src/**/*.ts", "relkit.config.ts"],
  }),
  "relkit.config.ts": `import { defineApp, defineEnv } from "relkit/config";
export default defineApp({ env: defineEnv({}), server: { port: 3000 } });
`,
  "src/services/hello/functions/hello.function.ts": `import { defineFunction } from "relkit/functions";
import { z } from "zod";
export default defineFunction({
  id: "hello.greet",
  input: z.object({ name: z.string().min(1) }),
  output: z.object({ message: z.string() }),
  handler: async ({ name }) => ({ message: \`Hello, \${name}!\` }),
});
`,
  "src/services/hello/service.ts": `import { defineService } from "relkit/services";
import greet from "./functions/hello.function.js";
export default defineService({ functions: { greet } });
`,
  "src/routes/hello/route.ts": `import { defineRoute } from "relkit/routes";
import hello from "@app/services/hello/service.js";
export const GET = defineRoute({ target: hello.greet });
`,
};

await mkdir(parent, { recursive: true });
const root = await mkdtemp(join(parent, "test-application-"));
try {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  const checked = spawnSync(process.execPath, [cli, "check"], { cwd: root, encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  // Twice, because every application evaluates the generated registry anew.
  for (const name of ["Ada", "Grace"]) {
    const application = await createTestApplication(
      defineApp({ env: defineEnv({}), server: { port: 3000 } }),
      { projectRoot: root },
    );
    try {
      const answer = await application.http.get(`/hello?name=${name}`);
      assert.equal(answer.status, 200);
      assert.deepEqual(await answer.json(), { message: `Hello, ${name}!` });
      assert.equal((await application.http.get("/hello")).status, 422);
    } finally {
      await application.close();
    }
  }
  const runtime = process.versions.bun
    ? `bun ${process.versions.bun}`
    : `node ${process.versions.node}`;
  console.log(`createTestApplication passed on ${runtime}`);
} finally {
  await rm(root, { recursive: true, force: true });
}
