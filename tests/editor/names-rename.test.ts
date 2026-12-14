/**
 * Rename in the editor (design D15, D19), through `relkit rename`'s planner and reference finder:
 * a name renames its `id`, its export and every reference; a durable kind, and a name whose word
 * comes from its file, are refused with the command to run; renaming a descriptor file whose name
 * is its word updates its export and every reference. TypeScript 5.9's language service with
 * RelKit's editor plugin, over the names fixture.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import type * as TypeScript from "typescript";
import { fixture, startNamesEditor, type NamesEditor } from "./names-editor.js";

let editor: NamesEditor;
beforeAll(() => {
  editor = startNamesEditor();
}, 120_000);

const ORDERS = "src/services/orders";

/** The caret inside a needle's first match in a file. */
function caret(file: string, needle: string, offset: number) {
  const path = fixture(file);
  return { path, position: editor.read(path).indexOf(needle) + offset };
}

/** Applies edits per file and returns each changed file's new text, by fixture path. */
function apply(changes: ReadonlyMap<string, readonly TypeScript.TextChange[]>) {
  const files: Record<string, string> = {};
  for (const [file, edits] of changes) {
    let text = editor.read(file);
    for (const { span, newText } of [...edits].sort((a, b) => b.span.start - a.span.start))
      text = text.slice(0, span.start) + newText + text.slice(span.start + span.length);
    files[file.slice(fixture("").length + 1)] = text;
  }
  return files;
}

/** Renames at a caret to a typed word, as an editor applies the locations. */
function rename(file: string, needle: string, offset: number, word: string) {
  const { path, position } = caret(file, needle, offset);
  const info = editor.plugin.getRenameInfo(path, position, {});
  const locations =
    editor.plugin.findRenameLocations(path, position, false, false, {
      providePrefixAndSuffixTextForRename: true,
    }) ?? [];
  const changes = new Map<string, TypeScript.TextChange[]>();
  for (const { fileName, textSpan, prefixText = "", suffixText = "" } of locations)
    changes.set(fileName, [
      ...(changes.get(fileName) ?? []),
      { span: textSpan, newText: `${prefixText}${word}${suffixText}` },
    ]);
  return { info, files: apply(changes) };
}

describe("rename a name", () => {
  test("a function renames its id, its export and every reference", () => {
    const { info, files } = rename(
      "src/routes/orders/route.ts",
      '"orders.createOrder"',
      9,
      "placeOrder",
    );
    expect(info).toMatchObject({ canRename: true, displayName: "orders.createOrder" });
    expect(Object.keys(files).sort()).toEqual([
      "src/routes/orders/route.ts",
      `${ORDERS}/create-order.function.ts`,
      `${ORDERS}/reorder.function.ts`,
      `${ORDERS}/service.ts`,
    ]);
    const own = files[`${ORDERS}/create-order.function.ts`]!;
    expect(own).toContain('id: "placeOrder"');
    expect(own).toContain("export const placeOrder = defineFunction");
    expect(files[`${ORDERS}/service.ts`]).toContain('"orders.placeOrder"');
    expect(files["src/routes/orders/route.ts"]).toContain('POST: "orders.placeOrder"');
    const reorder = files[`${ORDERS}/reorder.function.ts`]!;
    expect(reorder).toContain('functions: ["orders.placeOrder"]');
    expect(reorder).toContain("context.functions.orders.placeOrder(input)");
    for (const text of Object.values(files)) expect(text).not.toContain("createOrder");
  });

  test("the export starts the same rename", () => {
    const fromExport = rename(
      `${ORDERS}/create-order.function.ts`,
      "createOrder =",
      2,
      "placeOrder",
    );
    const fromName = rename("src/routes/orders/route.ts", '"orders.createOrder"', 9, "placeOrder");
    expect(fromExport.files).toEqual(fromName.files);
  });

  test("a function whose word comes from its file name is refused with what to do", () => {
    const { info, files } = rename(
      "src/routes/orders/route.ts",
      '"orders.getOrder"',
      9,
      "fetchOrder",
    );
    expect(info).toEqual({
      canRename: false,
      localizedErrorMessage: `orders.getOrder takes its word from its file name, and an editor rename cannot move a file. Rename ${ORDERS}/get-order.function.ts instead, or run relkit rename function orders.getOrder <new name> --write.`,
    });
    expect(files).toEqual({});
  });

  test("a task is refused with the command and flag to use", () => {
    const { info, files } = rename(
      `${ORDERS}/export-orders.job.ts`,
      '"orders.exportOrders"',
      9,
      "dump",
    );
    expect(info).toEqual({
      canRename: false,
      localizedErrorMessage:
        "Runs, schedules and deduplication are keyed by the task's ID, so renaming orders.exportOrders changes what they route to. Run relkit rename task orders.exportOrders <new name> --write --accept-identity-change.",
    });
    expect(files).toEqual({});
  });

  test("other identifiers keep the host's rename", () => {
    const { path, position } = caret(`${ORDERS}/reorder.function.ts`, "input, context", 1);
    expect(editor.plugin.getRenameInfo(path, position, {})).toEqual(
      editor.host.getRenameInfo(path, position, {}),
    );
  });
});

describe("rename a descriptor file", () => {
  test("get-order.function.ts to fetch-order.function.ts updates its export and every reference", () => {
    const from = fixture(`${ORDERS}/get-order.function.ts`);
    const to = fixture(`${ORDERS}/fetch-order.function.ts`);
    const edits = editor.plugin.getEditsForFileRename(from, to, {}, {});
    const files = apply(new Map(edits.map((entry) => [entry.fileName, entry.textChanges])));
    // The host updates the module paths, the registry's included; the plugin adds the rest.
    expect(Object.keys(files).sort()).toEqual([
      "registry/context-registry.d.ts",
      "src/routes/orders/route.ts",
      `${ORDERS}/create-order.function.ts`,
      `${ORDERS}/get-order.function.ts`,
      `${ORDERS}/lookup-order.tool.ts`,
      `${ORDERS}/reorder.function.ts`,
      `${ORDERS}/service.ts`,
    ]);
    expect(files[`${ORDERS}/get-order.function.ts`]).toContain(
      "export const fetchOrder = defineFunction",
    );
    const create = files[`${ORDERS}/create-order.function.ts`]!;
    expect(create).toContain('functions: ["orders.fetchOrder"]');
    expect(create).toContain("context.functions.orders.fetchOrder(input)");
    expect(files[`${ORDERS}/lookup-order.tool.ts`]).toContain('target: "orders.fetchOrder"');
    expect(files[`${ORDERS}/service.ts`]).toContain('"orders.fetchOrder"');
    expect(files["src/routes/orders/route.ts"]).toContain('GET: "orders.fetchOrder"');
    const reorder = files[`${ORDERS}/reorder.function.ts`]!;
    expect(reorder).toContain('import type { fetchOrder } from "./fetch-order.function.js";');
    expect(reorder).toContain("typeof fetchOrder;");
    // The generated registry is written again by relkit dev; every authored file has the new name.
    for (const [file, text] of Object.entries(files))
      if (file.startsWith("src/")) expect(text).not.toContain("getOrder");
  }, 120_000);

  test("a file whose word comes from its id keeps only the host's edits", () => {
    const from = fixture(`${ORDERS}/create-order.function.ts`);
    const to = fixture(`${ORDERS}/place-order.function.ts`);
    expect(editor.plugin.getEditsForFileRename(from, to, {}, {})).toEqual(
      editor.host.getEditsForFileRename(from, to, {}, {}),
    );
  }, 120_000);
});

describe("a refused or failed rename", () => {
  test("a rename that writes the word in two spellings is refused with the command", () => {
    const path = fixture(`${ORDERS}/cancel-order.function.ts`);
    editor.write(
      path,
      `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const cancelOrder = defineFunction({
  id: "orders.cancel-order",
  input: s.object({}),
  output: s.object({}),
  handler: () => ({}),
});
`,
    );
    try {
      const { info, files } = rename(`${ORDERS}/cancel-order.function.ts`, "cancelOrder =", 2, "x");
      expect(info).toEqual({
        canRename: false,
        localizedErrorMessage:
          "Renaming orders.cancelOrder writes its new word in two spellings, which an editor rename cannot do. Run relkit rename function orders.cancelOrder <new name> --write.",
      });
      expect(files).toEqual({});
    } finally {
      editor.restore(path);
    }
  });

  test("a RelKit hook that throws returns the host's result and logs why", () => {
    const logs: string[] = [];
    // RelKit's part reads the program; the host's own methods do not go through this one.
    // The host's own file rename takes about 15 s on this fixture, so a marker stands in for it.
    const hostEdits = [{ fileName: "host", textChanges: [] }];
    const broken = {
      ...editor.host,
      getProgram: () => {
        throw new Error("RelKit part failed");
      },
      getEditsForFileRename: () => hostEdits,
    };
    const plugin = editor.pluginOver(broken, logs);
    const from = fixture(`${ORDERS}/get-order.function.ts`);
    const to = fixture(`${ORDERS}/fetch-order.function.ts`);
    expect(plugin.getEditsForFileRename(from, to, {}, {})).toEqual(hostEdits);
    const file = fixture(`${ORDERS}/create-order.function.ts`);
    expect(plugin.getSuggestionDiagnostics(file)).toEqual(
      editor.host.getSuggestionDiagnostics(file),
    );
    const { path, position } = caret("src/routes/orders/route.ts", '"orders.createOrder"', 9);
    expect(plugin.getRenameInfo(path, position, {})).toEqual(
      editor.host.getRenameInfo(path, position, {}),
    );
    expect(plugin.getDefinitionAndBoundSpan(path, position)).toEqual(
      editor.host.getDefinitionAndBoundSpan(path, position),
    );
    expect(logs.map((line) => line.slice(0, line.indexOf(" failed")))).toEqual([
      "[relkit] getEditsForFileRename",
      "[relkit] getSuggestionDiagnostics",
      "[relkit] getRenameInfo",
      "[relkit] getDefinitionAndBoundSpan",
    ]);
    expect(logs[0]).toContain("RelKit part failed");
  }, 120_000);
});
