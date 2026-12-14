/**
 * Deprecated forms and the stale-registry note in the editor (design D17, D19): each form shows at
 * its place with the warning `relkit check` gives, and an unknown name gets a note when a descriptor
 * file is newer than the generated registry. The error on the unknown name is the compiler's own:
 * plain `tsc` reports it without the plugin, and the plugin adds no error. TypeScript 5.9's language
 * service with RelKit's editor plugin, over the names fixture with files changed in memory.
 */
import { afterEach, beforeAll, describe, expect, test } from "bun:test";
import type * as TypeScript from "typescript";
import { fixture, startNamesEditor, type NamesEditor } from "./names-editor.js";

let editor: NamesEditor;
beforeAll(() => {
  editor = startNamesEditor();
}, 120_000);

const changed = new Set<string>();
afterEach(() => {
  for (const file of changed) editor.restore(file);
  changed.clear();
});

/** Replaces or adds a fixture file in memory until the test ends. */
function write(path: string, text: string) {
  const file = fixture(path);
  changed.add(file);
  editor.write(file, text);
  return file;
}

/** The RelKit suggestions of a file: the underlined text and the message. */
function suggestions(file: string) {
  const text = editor.read(file);
  return editor.plugin
    .getSuggestionDiagnostics(file)
    .filter((diagnostic) => diagnostic.source === "relkit")
    .map((diagnostic) => ({
      at: text.slice(diagnostic.start!, diagnostic.start! + diagnostic.length!),
      category: editor.ts.DiagnosticCategory[diagnostic.category],
      message: editor.ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
    }));
}

const ORDERS = "src/services/orders";

describe("each deprecated form shows at its place", () => {
  test("a default-exported descriptor", () => {
    const file = write(
      `${ORDERS}/cancel-order.function.ts`,
      `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export default defineFunction({ input: s.object({}), output: s.object({}), handler: () => ({}) });
`,
    );
    expect(suggestions(file)).toEqual([
      {
        at: "export default defineFunction({ input: s.object({}), output: s.object({}), handler: () => ({}) });",
        category: "Warning",
        message:
          "RELKIT_EXPORT_DEFAULT: This function is the file's default export. Export it by name: export const cancelOrder = …. relkit migrate rewrites the export and its imports.",
      },
    ]);
  });

  test("a descriptor exported under another name than its word", () => {
    const path = `${ORDERS}/reorder.function.ts`;
    const file = write(
      path,
      editor.read(fixture(path)).replace("export const reorder", "export const again"),
    );
    expect(suggestions(file)).toEqual([
      expect.objectContaining({
        category: "Warning",
        message:
          "RELKIT_EXPORT_NAME: This function is exported as again, not as its word reorder. Export it as reorder. relkit migrate renames it without changing its stored ID.",
      }),
    ]);
  });

  test("a map dependency", () => {
    const path = `${ORDERS}/create-order.function.ts`;
    const text = editor
      .read(fixture(path))
      .replace(
        'import { s } from "relkit/schema";',
        'import { s } from "relkit/schema";\nimport { getOrder } from "./get-order.function.js";',
      )
      .replace(
        'dependencies: { functions: ["orders.getOrder"] }',
        "dependencies: { functions: { getOrder } }",
      )
      .replace("context.functions.orders.getOrder(input)", "context.functions.getOrder(input)");
    const file = write(path, text);
    expect(suggestions(file)).toEqual([
      {
        at: "dependencies: { functions: { getOrder } }",
        category: "Warning",
        message:
          'RELKIT_DEPRECATED_DEPENDENCY_IMPORTS: This definition declares dependencies as maps of imported descriptors. Name them in lists instead: dependencies: { functions: ["orders.getOrder"] }. Run relkit migrate: rule dependencies-by-name writes the lists and the handler paths. See https://relkit.dev/guides/upgrade/relkit-1-3#dependencies-by-name.',
      },
    ]);
    expect(editor.host.getSemanticDiagnostics(file)).toEqual([]);
  });

  test("a reference by import, from the check's syntax probe", () => {
    const file = write(
      `${ORDERS}/export-orders.job.ts`,
      `import { defineJob } from "relkit/jobs";
import { exportOrders as task } from "./export-orders.task.js";

export const exportOrders = defineJob({ task });
`,
    );
    expect(suggestions(file)).toEqual([
      {
        at: "task",
        category: "Warning",
        message:
          'RELKIT_DEPRECATED_REFERENCE_IMPORTS: This job names its task by import. Write its name: task: "orders.exportOrders". Run relkit migrate: rule references-by-name writes the names. See https://relkit.dev/guides/upgrade/relkit-1-3#references-by-name.',
      },
    ]);
  });

  test("the current forms show nothing", () => {
    const files = ["create-order.function.ts", "reorder.function.ts", "not-found.error.ts"];
    for (const path of [...files, "service.ts", "export-orders.job.ts", "support.agent.ts"])
      expect(suggestions(fixture(`${ORDERS}/${path}`))).toEqual([]);
  });
});

describe("an unknown name", () => {
  const REGISTRY = fixture("registry/context-registry.d.ts");
  const NEW = `${ORDERS}/refund-order.function.ts`;
  const LISTING = `${ORDERS}/reorder.function.ts`;

  /** Adds a new descriptor file and lists its name, which the registry does not hold yet. */
  function addNewFile() {
    const created = write(
      NEW,
      `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const refundOrder = defineFunction({ input: s.object({}), output: s.object({}), handler: () => ({}) });
`,
    );
    const listing = write(
      LISTING,
      editor
        .read(fixture(LISTING))
        .replace('["orders.createOrder"]', '["orders.createOrder", "orders.refundOrder"]'),
    );
    return { created, listing };
  }

  test("gets a note when a descriptor file is newer than the registry", () => {
    const { created, listing } = addNewFile();
    editor.date(REGISTRY, new Date(2026, 0, 1));
    editor.date(created, new Date(2026, 0, 2));
    const errors = editor.plugin.getSemanticDiagnostics(listing);
    expect(
      errors.map((error) => editor.read(listing).slice(error.start!, error.start! + error.length!)),
    ).toEqual(['"orders.refundOrder"']);
    expect(suggestions(listing)).toEqual([
      {
        at: '"orders.refundOrder"',
        category: "Message",
        message: `The generated registry is older than ${NEW}, so this name may be new. Run relkit check, or keep relkit dev running, to update the registry.`,
      },
    ]);
  });

  test("gets no note while the registry is current", () => {
    const { created, listing } = addNewFile();
    editor.date(REGISTRY, new Date(2026, 0, 3));
    editor.date(created, new Date(2026, 0, 2));
    expect(suggestions(listing)).toEqual([]);
  });

  test("is an error tsc reports alone, and the plugin adds none", () => {
    const { listing } = addNewFile();
    const ts = editor.ts;
    const program = editor.host.getProgram()!;
    // A fresh compiler over the same files, as `tsc` builds it, without the language service.
    const host = ts.createCompilerHost(program.getCompilerOptions());
    const read = host.readFile;
    host.readFile = (file) =>
      file === listing || file === fixture(NEW) ? editor.read(file) : read(file);
    const fresh = ts.createProgram(
      [...program.getRootFileNames()],
      program.getCompilerOptions(),
      host,
    );
    const errors = ts
      .getPreEmitDiagnostics(fresh)
      .map(
        (error: TypeScript.Diagnostic) =>
          `${error.file?.fileName.slice(fixture("").length + 1)}: ${error.file?.text.slice(error.start!, error.start! + error.length!)}`,
      );
    expect(errors).toEqual([`${LISTING}: "orders.refundOrder"`]);
    for (const file of program.getRootFileNames())
      expect(editor.plugin.getSemanticDiagnostics(file)).toEqual(
        editor.host.getSemanticDiagnostics(file),
      );
  }, 120_000);
});
