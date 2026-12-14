/** Extracted descriptors for compiler tests of services in the name form and with member maps. */
import * as ts from "relkit-typescript";
import { readFacts } from "../../packages/cli/src/compiler/discovery/source-facts.ts";
import { NORMALIZE_CODES, normalizeCompilation } from "../../packages/cli/src/compiler/index.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";

export const schema = {
  $relkit: "schema",
  jsonSchema: { type: "object", properties: {}, required: [] },
};
const factories: Record<string, string> = {
  function: "defineFunction",
  cache: "defineCache",
  event: "defineEvent",
  bucket: "defineBucket",
  channel: "defineChannel",
  task: "defineTask",
  error: "defineError",
  constants: "defineConstants",
  prompt: "definePrompt",
  tool: "defineTool",
  agent: "defineAgent",
  email: "defineEmail",
  pdf: "definePdf",
  job: "defineJob",
};

/** One descriptor file; `id` is written into its source and metadata when given. */
export function file(
  kind: string,
  path: string,
  binding: string,
  id?: string,
): ExtractedDescriptor {
  const option = id === undefined ? "" : `id: ${JSON.stringify(id)}, `;
  const source = `export const ${binding} = ${factories[kind]}({ ${option}input: schema });`;
  const facts = readFacts(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true));
  const declared = id ?? `unbound.${binding.toLowerCase()}`;
  const metadata = kind === "function" ? { input: schema, output: schema } : {};
  return {
    descriptor: { kind, id: declared, ref: { kind, id: declared }, metadata } as never,
    source: { file: path, line: 1, column: 1 },
    exportName: binding,
    exportKind: "named",
    facts,
    ...(facts.exports.get(binding) === undefined
      ? {}
      : { exportFact: facts.exports.get(binding)! }),
    reference: {
      generationId: "test",
      descriptorId: declared,
      kind,
      module: path,
      exportName: binding,
    },
  };
}

/** The service; `maps` gives it a member map, the earlier form. */
export function service(
  maps: boolean,
  members: readonly ExtractedDescriptor[],
): ExtractedDescriptor {
  const path = "src/services/orders/service.ts";
  const source = maps
    ? "export const orders = defineService({ functions: { createOrder } });"
    : "export const orders = defineService({});";
  const facts = readFacts(ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true));
  const functions = Object.fromEntries(
    members
      .filter(({ descriptor }) => descriptor.kind === "function")
      .map(({ exportName, descriptor }) => [exportName, descriptor]),
  );
  return {
    descriptor: {
      kind: "service",
      id: "unbound.service",
      ref: { kind: "service", id: "unbound.service" },
      metadata: maps ? { functions } : {},
    } as never,
    source: { file: path, line: 1, column: 1 },
    exportName: "orders",
    exportKind: "named",
    facts,
    ...(facts.exports.get("orders") === undefined
      ? {}
      : { exportFact: facts.exports.get("orders")! }),
    reference: {
      generationId: "test",
      descriptorId: "unbound.service",
      kind: "service",
      module: path,
      exportName: "orders",
    },
  };
}

export const idsOf = (extracted: readonly ExtractedDescriptor[]) => {
  const result = normalizeCompilation({ extracted, projectRoot: "/workspace/app" });
  const identityCodes: readonly string[] = [
    NORMALIZE_CODES.identityAmbiguous,
    NORMALIZE_CODES.errorIdRequired,
  ];
  return {
    ids: Object.fromEntries(result.descriptors.map(({ source, id }) => [source.file, id])),
    identity: result.diagnostics.filter(({ code }) => identityCodes.includes(code)),
    descriptors: result.descriptors,
  };
};
