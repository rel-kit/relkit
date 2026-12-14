/**
 * The built plugin (`packages/cli/dist/editor.cjs`, from `scripts/package-editor.ts`), loaded the
 * way tsserver loads it and given TypeScript 5.9: go-to-definition and rename on the names fixture
 * run through the bundle, whose shared planner reads the TypeScript the editor passed in. Build
 * the CLI first (`bun run build` in `packages/cli`).
 */
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { beforeAll, describe, expect, test } from "bun:test";
import { fixture, startNamesEditor, type EditorPlugin, type NamesEditor } from "./names-editor.js";

const BUNDLE = resolve(import.meta.dir, "../../packages/cli/dist/editor.cjs");

let editor: NamesEditor;
beforeAll(() => {
  if (!existsSync(BUNDLE))
    throw new Error(`${BUNDLE} is missing. Run bun run build in packages/cli first.`);
  const plugin = createRequire(import.meta.path)(BUNDLE) as EditorPlugin;
  editor = startNamesEditor(plugin);
}, 120_000);

describe("the built plugin", () => {
  test("opens the file that defines a name", () => {
    const path = fixture("src/routes/orders/route.ts");
    const position = editor.read(path).indexOf('"orders.getOrder"') + 2;
    const definitions = editor.plugin.getDefinitionAndBoundSpan(path, position)?.definitions ?? [];
    expect(definitions.map((entry) => entry.fileName)).toEqual([
      fixture("src/services/orders/get-order.function.ts"),
    ]);
  });

  test("renames a function at every reference", () => {
    const path = fixture("src/routes/orders/route.ts");
    const position = editor.read(path).indexOf('"orders.createOrder"') + 9;
    expect(editor.plugin.getRenameInfo(path, position, {})).toMatchObject({
      canRename: true,
      displayName: "orders.createOrder",
    });
    const locations = editor.plugin.findRenameLocations(path, position, false, false, {}) ?? [];
    expect(new Set(locations.map((entry) => entry.fileName.slice(fixture("").length + 1)))).toEqual(
      new Set([
        "src/routes/orders/route.ts",
        "src/services/orders/create-order.function.ts",
        "src/services/orders/reorder.function.ts",
        "src/services/orders/service.ts",
      ]),
    );
  });
});
