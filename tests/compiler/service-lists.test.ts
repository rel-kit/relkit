/**
 * Services as lists (design D7): a list service's names give the same graph and public marking as a
 * map, and naming another service's descriptor is `RELKIT_DOMAIN_BOUNDARY`.
 */
import { describe, expect, test } from "bun:test";
import * as ts from "relkit-typescript";
import { readFacts } from "../../packages/cli/src/compiler/discovery/source-facts.ts";
import { normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { file, schema } from "./name-form-harness.ts";

/** Service source texts, the evidence the domain checks read. */
const sourceOf = new WeakMap<object, string>();

/** A service in `src/services/<folder>/service.ts` evaluated to `value`. */
function serviceOf(folder: string, source: string, value: Record<string, unknown>) {
  const path = `src/services/${folder}/service.ts`;
  const descriptor = {
    kind: "service",
    id: "unbound.service",
    ref: { kind: "service", id: "unbound.service" },
    metadata: value,
  };
  sourceOf.set(descriptor, source);
  const facts = readFacts(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true));
  return {
    descriptor: descriptor as never,
    source: { file: path, line: 1, column: 1 },
    exportName: folder,
    exportKind: "named",
    facts,
    ...(facts.exports.get(folder) === undefined ? {} : { exportFact: facts.exports.get(folder)! }),
    reference: {
      generationId: "test",
      descriptorId: "unbound.service",
      kind: "service",
      module: path,
      exportName: folder,
    },
  } as ExtractedDescriptor;
}

const ref = (kind: string, id: string, extra: Record<string, unknown> = {}) => ({
  kind,
  id,
  ref: { kind, id },
  ...extra,
});
const createOrder = file(
  "function",
  "src/services/orders/functions/create-order.function.ts",
  "createOrder",
  "orders.createOrder",
);
const getOrder = file(
  "function",
  "src/services/orders/functions/get-order.function.ts",
  "getOrder",
  "orders.getOrder",
);
const listed = serviceOf(
  "orders",
  'export const orders = defineService({ functions: ["orders.createOrder"] });',
  { functions: ["orders.createOrder"] },
);
const mapped = serviceOf(
  "orders",
  "export const orders = defineService({ functions: { createOrder } });",
  { createOrder: ref("function", "orders.createOrder", { input: schema, output: schema }) },
);
const compile = (extracted: readonly ExtractedDescriptor[]) =>
  normalizeCompilation({
    extracted,
    projectRoot: "/workspace/app",
    sources: extracted.map(({ source, descriptor }) => ({
      fileName: `/workspace/app/${source.file}`,
      text: sourceOf.get(descriptor) ?? "",
    })),
  });

describe("services as lists", () => {
  test("the graph of a list service equals the same service written with a map", () => {
    const fromList = compile([listed, createOrder, getOrder]);
    const fromMap = compile([mapped, createOrder, getOrder]);
    expect(fromList.diagnostics.filter(({ severity }) => severity === "error")).toEqual([]);
    expect(fromList.graph).toEqual(fromMap.graph);
    const service = fromList.graph.nodes.find(({ kind }) => kind === "service");
    expect(service).toMatchObject({ functions: [{ name: "createOrder" }] });
  });

  test("a listed function is public; an unlisted one is internal", () => {
    const exposure = Object.fromEntries(
      compile([listed, createOrder, getOrder])
        .descriptors.filter(({ kind }) => kind === "function")
        .map(({ id, exposure }) => [id, exposure]),
    );
    expect(exposure).toEqual({ "orders.createOrder": "public", "orders.getOrder": "internal" });
  });

  test("another service's name is RELKIT_DOMAIN_BOUNDARY; an unknown name does not resolve", () => {
    const billing = serviceOf("billing", "export const billing = defineService({});", {});
    const charge = file(
      "function",
      "src/services/billing/functions/charge.function.ts",
      "charge",
      "billing.charge",
    );
    const orders = serviceOf(
      "orders",
      'export const orders = defineService({ functions: ["billing.charge", "orders.missing"] });',
      { functions: ["billing.charge", "orders.missing"] },
    );
    const found = compile([orders, billing, charge]).diagnostics.filter(({ message }) =>
      message.startsWith("The service lists"),
    );
    expect(found.map(({ code, message }) => [code, message])).toEqual([
      [
        "RELKIT_DOMAIN_BOUNDARY",
        "The service lists the function billing.charge, which belongs to the service billing. A service lists only its own functions.",
      ],
      [
        "RELKIT_MISSING_TARGET",
        "The service lists the function orders.missing, which does not exist.",
      ],
    ]);
  });
});
