/** Selected native auth adds its SDKs and keeps each package manager's authored metadata as written. */
import { expect, test } from "bun:test";
import { mergeScaffoldManifest } from "../../packages/cli/src/scaffolding/plan-manifest.js";
import { SCAFFOLD_DEPENDENCIES } from "../../packages/create-relkit/src/scaffold-catalog.js";

function merge(value: object, auth = true) {
  return mergeScaffoldManifest(
    JSON.stringify(value),
    new Set(auth ? ["@relkit/better-auth", "better-auth"] : []),
    new Map(),
  );
}

const source = {
  dependencies: { effect: "4.0.1" },
  overrides: { unrelated: { ".": "2.0.0", child: "3.0.0" } },
  pnpm: { settings: { preserve: true }, overrides: { other: "4.0.0" } },
};

test("unselected auth adds no SDK, type package or override", () => {
  const result = JSON.parse(merge(source, false).content);
  expect(result.dependencies).toEqual(source.dependencies);
  expect(result.devDependencies).toBeUndefined();
  expect(result.overrides).toEqual(source.overrides);
  expect(result.pnpm).toEqual(source.pnpm);
});

test("selected auth adds Better Auth and no override: it pins its own fetch client", () => {
  const first = merge(source);
  const result = JSON.parse(first.content);
  expect(result.dependencies["better-auth"]).toBe(SCAFFOLD_DEPENDENCIES["better-auth"].version);
  expect(result.devDependencies).toBeUndefined();
  expect(result.overrides).toEqual(source.overrides);
  expect(result.pnpm).toEqual(source.pnpm);
  const again = mergeScaffoldManifest(
    first.content,
    new Set(["@relkit/better-auth", "better-auth"]),
    new Map(),
  );
  expect(again.content).toBe(first.content);
  expect(again.added).toEqual({});
});
