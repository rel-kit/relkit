/** Retains an actual native compiled graph's logical contract while preserving physical graph hashes as separate provenance. */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Schema } from "effect";
import { validateGraphShape } from "relkit/graph";
import { layoutContract } from "../../../packages/cli/src/compiler/layout-contract.js";
import type { NormalizedGraph } from "../../../packages/cli/src/compiler/normalize-graph-types.js";
import { CheckedCommerceApplication } from "./paired-commerce.schemas.js";

/**
 * Decodes the exact native compiler result and retains every policy, schema, binding and logical resource identity.
 * @param text - The complete native CLI JSON result.
 * @param projectRoot - The checked project, which `outputs.graph.path` is relative to.
 * @returns Logical comparison contract and independent physical build provenance.
 */
export function commerceGraphContract(text: string, projectRoot: string) {
  const checked = Schema.decodeUnknownSync(Schema.fromJsonString(CheckedCommerceApplication))(text);
  const graph = readFileSync(resolve(projectRoot, checked.outputs.graph.path), "utf8");
  const value = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json))(graph);
  if (!isCompilerGraph(value)) throw new Error("Invalid native compiler output");
  return { logical: layoutContract(value), graphHash: checked.graphHash };
}

/**
 * Grants the compiler's native static projection only after authoritative graph validation.
 * @typeParam Value - Original decoded compiler JSON.
 * @param value - Actual generated graph contract.
 * @returns Whether its complete native graph contract validated.
 */
function isCompilerGraph<Value>(value: Value): value is Value & NormalizedGraph {
  validateGraphShape(value);
  return true;
}
