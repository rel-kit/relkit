/**
 * Go-to-definition on a name (design D19): a string typed from `Relkit.Names` opens the file that
 * defines the descriptor, in each place a name is written. Measured with TypeScript 5.9's language
 * service and RelKit's editor plugin over the names fixture.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { fixture, startNamesEditor, type NamesEditor } from "./names-editor.js";

let editor: NamesEditor;
beforeAll(() => {
  editor = startNamesEditor();
}, 120_000);

/** The files and spans go-to-definition opens from a string in a file. */
function definitions(file: string, needle: string, last = false) {
  const path = fixture(file);
  const text = editor.read(path);
  const position = (last ? text.lastIndexOf(needle) : text.indexOf(needle)) + 2;
  return (editor.plugin.getDefinitionAndBoundSpan(path, position)?.definitions ?? []).map(
    (entry) => {
      const target = editor.read(entry.fileName);
      return {
        file: entry.fileName.slice(fixture("").length + 1),
        at: target.slice(entry.textSpan.start, entry.textSpan.start + entry.textSpan.length),
      };
    },
  );
}

describe("a name opens the file that defines it", () => {
  test("a dependency name", () => {
    expect(
      definitions("src/services/orders/create-order.function.ts", '"orders.getOrder"'),
    ).toEqual([{ file: "src/services/orders/get-order.function.ts", at: "getOrder" }]);
  });

  test("a route target", () => {
    expect(definitions("src/routes/orders/route.ts", '"orders.getOrder"')).toEqual([
      { file: "src/services/orders/get-order.function.ts", at: "getOrder" },
    ]);
  });

  test("a job's task, though a job has the same name", () => {
    expect(
      definitions("src/services/orders/export-orders.job.ts", '"orders.exportOrders"'),
    ).toEqual([{ file: "src/services/orders/export-orders.task.ts", at: "exportOrders" }]);
  });

  test("a service's task and job entries", () => {
    const service = "src/services/orders/service.ts";
    expect(definitions(service, '"orders.exportOrders"')).toEqual([
      { file: "src/services/orders/export-orders.task.ts", at: "exportOrders" },
    ]);
    expect(definitions(service, '"orders.exportOrders"', true)).toEqual([
      { file: "src/services/orders/export-orders.job.ts", at: "exportOrders" },
    ]);
  });

  test("a tool's target", () => {
    expect(definitions("src/services/orders/lookup-order.tool.ts", '"orders.getOrder"')).toEqual([
      { file: "src/services/orders/get-order.function.ts", at: "getOrder" },
    ]);
  });

  test("an agent's tool", () => {
    expect(definitions("src/services/orders/support.agent.ts", '"orders.lookupOrder"')).toEqual([
      { file: "src/services/orders/lookup-order.tool.ts", at: "lookupOrder" },
    ]);
  });

  test("an error name, in errors and in context.fail", () => {
    const file = "src/services/orders/get-order.function.ts";
    const error = [{ file: "src/services/orders/not-found.error.ts", at: "notFound" }];
    expect(definitions(file, '"orders.notFound"')).toEqual(error);
    expect(definitions(file, '"orders.notFound"', true)).toEqual(error);
  });

  test("a notification, though a function has the same name", () => {
    const folder = "src/services/orders";
    const registry = fixture("registry/context-registry.d.ts");
    editor.write(
      fixture(`${folder}/get-order.notification.ts`),
      `import { defineNotification } from "relkit/notifications";
import { s } from "relkit/schema";
export const getOrder = defineNotification({
  input: s.object({ name: s.string() }),
  content: ({ name }) => ({ title: name }),
});
`,
    );
    editor.write(
      registry,
      editor.read(registry).replace(
        "interface Jobs {",
        `interface Notifications {
        readonly "orders.getOrder": (typeof import("../src/services/orders/get-order.notification.js"))["getOrder"];
      }
      interface Jobs {`,
      ),
    );
    editor.write(
      fixture(`${folder}/tell.function.ts`),
      `import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
export const tell = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: { notifications: ["orders.getOrder"] },
  handler: async () => ({}),
});
`,
    );
    try {
      expect(definitions(`${folder}/tell.function.ts`, '"orders.getOrder"')).toEqual([
        { file: `${folder}/get-order.notification.ts`, at: "getOrder" },
      ]);
    } finally {
      editor.restore(registry);
      editor.restore(fixture(`${folder}/get-order.notification.ts`));
      editor.restore(fixture(`${folder}/tell.function.ts`));
    }
  });

  test("a string not typed from the registry keeps the host's definitions", () => {
    const path = fixture("src/services/orders/create-order.function.ts");
    const position = editor.read(path).indexOf('"createOrder"') + 2;
    expect(editor.plugin.getDefinitionAndBoundSpan(path, position)).toEqual(
      editor.host.getDefinitionAndBoundSpan(path, position),
    );
  });
});
