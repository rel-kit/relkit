/**
 * The evaluator imports each candidate by a URL. Where the runtime keys modules by URL, a query
 * would load a second copy of a file another candidate imports, and one descriptor would get two
 * identities; there the URL must be the plain path.
 */
import { expect, it } from "@effect/vitest";
import { pathToFileURL } from "node:url";
import {
  candidateUrl,
  keysModulesByUrl,
} from "../../../src/compiler/discovery/evaluator-child-framing.js";

const file = "/app/src/services/orders/prompts/support.prompt.ts";
const plain = pathToFileURL(file).href;

it("Node and Bun from 1.5 key modules by URL", () => {
  expect(keysModulesByUrl(undefined)).toBe(true);
  expect(keysModulesByUrl("1.5.0")).toBe(true);
  expect(keysModulesByUrl("2.0.0")).toBe(true);
  expect(keysModulesByUrl("1.4.5")).toBe(false);
  expect(keysModulesByUrl("1.4.1")).toBe(false);
});

it("a candidate keeps the generation query only where modules are keyed by path", () => {
  expect(candidateUrl(file, "g1", "1.4.5")).toBe(`${plain}?relkit_generation=g1`);
  expect(candidateUrl(file, "g1", "1.5.0")).toBe(plain);
  expect(candidateUrl(file, "g1", undefined)).toBe(plain);
});
