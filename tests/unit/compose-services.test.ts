/** The creation checks start a template's compose.yaml services on free ports before measuring. */
import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { publishedPorts } from "../../scripts/dev-readiness/compose-services.ts";

const templates = resolve(import.meta.dir, "../../templates/default/v1");

test("reads the published loopback ports of each service", async () => {
  const tasks = await readFile(join(templates, "tasks/compose.yaml"), "utf8");
  expect(publishedPorts(tasks)).toEqual([{ service: "db", host: 5432, container: 5432 }]);
  const agent = await readFile(join(templates, "agent/compose.yaml"), "utf8");
  expect(publishedPorts(agent)).toEqual([{ service: "redis", host: 6379, container: 6379 }]);
});
