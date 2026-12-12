/** The creation checks start a template's compose.yaml services on free ports before measuring. */
import { expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { publishedPorts, shareServices } from "../../scripts/dev-readiness/compose-services.ts";

const templates = resolve(import.meta.dir, "../../templates/default/v1");

test("reads the published loopback ports of each service", async () => {
  const tasks = await readFile(join(templates, "tasks/compose.yaml"), "utf8");
  expect(publishedPorts(tasks)).toEqual([{ service: "db", host: 5432, container: 5432 }]);
  const agent = await readFile(join(templates, "agent/compose.yaml"), "utf8");
  expect(publishedPorts(agent)).toEqual([{ service: "redis", host: 6379, container: 6379 }]);
});

test("a fresh project uses the services started for the fixture, not the template's fixed ports", async () => {
  const root = await mkdtemp(join(tmpdir(), "relkit-share-services-"));
  const fixture = join(root, "fixture");
  const fresh = join(root, "fresh");
  const plain = join(root, "plain");
  try {
    for (const directory of [fixture, fresh, plain]) await mkdir(directory);
    await writeFile(join(fixture, "compose.override.yaml"), "services: {}\n");
    await writeFile(join(fixture, ".env.local"), "REDIS_URL=redis://127.0.0.1:41234\n");
    await writeFile(join(fresh, ".env.local"), "REDIS_URL=redis://127.0.0.1:6379\n");
    await shareServices(fixture, fresh);
    expect(await readFile(join(fresh, ".env.local"), "utf8")).toBe(
      "REDIS_URL=redis://127.0.0.1:41234\n",
    );
    // A fixture that started no services leaves the fresh project as created.
    await shareServices(plain, fresh);
    await shareServices(fresh, plain);
    expect(await readFile(join(plain, ".env.local"), "utf8").catch(() => "absent")).toBe("absent");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
