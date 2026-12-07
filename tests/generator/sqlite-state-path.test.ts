/** Runtime SQLite files must not mutate prepared compilation inputs. */
import { expect, test } from "bun:test";
import { join } from "node:path";
import { project, add, registerAddCleanup } from "./add-acceptance-fixture.js";

registerAddCleanup();

test("generated SQLite defaults place mutable state below .relkit/state", async () => {
  const root = await project("minimal");
  await add(root, ["database", "--driver", "sqlite", "--no-install"]);
  expect(await Bun.file(join(root, "relkit.config.ts")).text()).toContain(
    'sqlite({ path: "./.relkit/state/app.sqlite" })',
  );
  // The path is pinned in the entry; no variable is listed.
  expect(await Bun.file(join(root, ".env.example")).text()).not.toContain(
    "DATABASE_PATH=./.relkit/state/app.sqlite",
  );
});
