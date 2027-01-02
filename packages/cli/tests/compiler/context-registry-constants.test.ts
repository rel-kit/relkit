/** The generated context registry: the flat constants type, and the keys of tasks and jobs. */
import { expect, it } from "@effect/vitest";
import type { ExtractedDescriptor } from "../../src/compiler/discovery/extract.js";
import { generateContextRegistry } from "../../src/compiler/context-registry.js";

const options = { projectRoot: "/workspace/app" };

it("leaves only the keys that two descriptors have out of the flat constants", () => {
  const line = constantsLine([
    constants("billing", "limits", { maxItems: 1, currency: "eur" }),
    constants("orders", "limits", { maxItems: 2, 'page"size': 20 }),
    constants("orders", "labels", { title: "Orders" }),
  ]);
  expect(line).toBe(
    `    readonly constants: Omit<${resolved("billing", "limits", "relkit/app")}, "maxItems"> & ` +
      `Omit<${resolved("orders", "limits", "relkit/app")}, "maxItems"> & ` +
      `${resolved("orders", "labels", "relkit/app")};`,
  );
});

it("renders the same bytes as before for an application without shared keys", () => {
  const limits = constants("orders", "limits", { maxItems: 2 });
  const labels = constants("orders", "labels", { title: "Orders" });
  const expected = `    readonly constants: ${resolved("orders", "limits")} & ${resolved("orders", "labels")};`;
  expect(constantsLine([limits, labels])).toBe(expected);
  // A service file that exports the constants again gives the same definition a second time.
  const again = { ...limits, reference: { ...limits.reference, module: "src/orders/service.ts" } };
  expect(constantsLine([limits, again as ExtractedDescriptor])).not.toContain("Omit<");
});

it("keys tasks and jobs by their stored ID", () => {
  const entries = [
    descriptor("task", "unbound.1", "orders", "sync", "task"),
    descriptor("job", "nightly", "orders", "nightly", "job"),
  ];
  const text = generateContextRegistry(entries, {
    ...options,
    identities: new Map([
      ["src/orders/task/sync.task.ts\0sync", "orders.sync"],
      ["src/orders/job/nightly.job.ts\0nightly", "orders.nightly"],
    ]),
  });
  expect(text).toMatch(/interface TaskRegistry \{\n {4}readonly "orders\.sync": /u);
  expect(text).toMatch(/interface JobRegistry \{\n {4}readonly "orders\.nightly": /u);
  expect(text).not.toContain("unbound");
});

/** The `constants` property of the generated registry. */
function constantsLine(entries: readonly ExtractedDescriptor[]): string | undefined {
  return generateContextRegistry(entries, options)
    .split("\n")
    .find((line) => line.startsWith("    readonly constants:"));
}

/** The type of one descriptor's resolved values. */
function resolved(service: string, name: string, from = "relkit"): string {
  const path = `../../src/${service}/constants/${name}.constants.js`;
  return `import("${from}").ResolvedConstants<typeof import("${path}")["${name}"]>`;
}

function constants(service: string, name: string, values: object): ExtractedDescriptor {
  const entry = descriptor("constants", `${service}.${name}`, service, name, "constants");
  return {
    ...entry,
    descriptor: { ...entry.descriptor, metadata: { values } },
  } as ExtractedDescriptor;
}

function descriptor(
  kind: string,
  id: string,
  service: string,
  name: string,
  directory: string,
): ExtractedDescriptor {
  const module = `src/${service}/${directory}/${name}.${kind}.ts`;
  return {
    descriptor: { kind, id },
    reference: { kind, descriptorId: id, module, exportName: name },
    source: { file: module, line: 3, column: 1 },
    exportName: name,
    exportKind: "named",
  } as unknown as ExtractedDescriptor;
}
