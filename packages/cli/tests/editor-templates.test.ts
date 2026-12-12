/** Verifies the editor plugin's template navigation and quick fixes on an in-memory project. */
import ts from "../src/typescript-parser.js";
import { describe, expect, test } from "vitest";
import initialize from "../src/editor.js";

const RECEIPT = "/app/src/services/orders/emails/order-receipt.email.ts";
const WELCOME = "/app/src/services/orders/emails/welcome.email.ts";
const TEMPLATE = "/app/src/templates/emails/order-receipt.tsx";

const files = new Map<string, string>([
  [
    RECEIPT,
    `import { defineEmail } from "relkit/emails";\nexport default defineEmail({ id: "orders.receipt", template: "order-reciept" });\n`,
  ],
  [
    WELCOME,
    `import { defineEmail } from "relkit/emails";\nexport default defineEmail({ id: "orders.welcome" });\n`,
  ],
  [
    TEMPLATE,
    `import type { TemplateProps } from "relkit/emails";\nexport default function Receipt(props: TemplateProps<"orders.receipt">) { return null; }\n`,
  ],
  ["/app/src/templates/emails/welcome.tsx", `export default function Welcome() { return null; }\n`],
  [
    "/app/src/templates/emails/order-summary.tsx",
    `export default function Summary() { return null; }\n`,
  ],
  ["/app/src/templates/emails/parts/footer.tsx", `export const Footer = () => null;\n`],
]);

function plugin() {
  const host: ts.LanguageServiceHost = {
    getCompilationSettings: () => ({ jsx: ts.JsxEmit.ReactJSX, noEmit: true }),
    getScriptFileNames: () => [...files.keys()],
    getScriptVersion: () => "0",
    getScriptSnapshot: (name) =>
      files.has(name) ? ts.ScriptSnapshot.fromString(files.get(name)!) : undefined,
    getCurrentDirectory: () => "/app",
    getDefaultLibFileName: (options) => ts.getDefaultLibFilePath(options),
    fileExists: (name) => files.has(name),
    readFile: (name) => files.get(name),
    readDirectory: (folder, extensions) =>
      [...files.keys()].filter(
        (name) => name.startsWith(`${folder}/`) && extensions!.some((ext) => name.endsWith(ext)),
      ),
  };
  const service = ts.createLanguageService(host);
  const proxy = initialize({ typescript: ts }).create({
    languageService: service,
    languageServiceHost: host,
  } as unknown as ts.server.PluginCreateInfo);
  return { service, proxy };
}

const at = (file: string, text: string) => files.get(file)!.indexOf(text) + 1;

describe("editor template names", () => {
  test("a template string goes to the template it names", () => {
    files.set(RECEIPT, files.get(RECEIPT)!.replace("order-reciept", "order-receipt"));
    try {
      const result = plugin().proxy.getDefinitionAndBoundSpan(
        RECEIPT,
        at(RECEIPT, '"order-receipt"'),
      );
      expect(result?.definitions?.map((entry) => entry.fileName)).toEqual([TEMPLATE]);
    } finally {
      files.set(RECEIPT, files.get(RECEIPT)!.replace("order-receipt", "order-reciept"));
    }
  });

  test("the id of a descriptor that names no template goes to the template of its file name", () => {
    const result = plugin().proxy.getDefinitionAndBoundSpan(
      WELCOME,
      at(WELCOME, '"orders.welcome"'),
    );
    expect(result?.definitions?.map((entry) => entry.fileName)).toEqual([
      "/app/src/templates/emails/welcome.tsx",
    ]);
  });

  test("the id in TemplateProps goes to the descriptor with that id", () => {
    const result = plugin().proxy.getDefinitionAndBoundSpan(
      TEMPLATE,
      at(TEMPLATE, '"orders.receipt"'),
    );
    const target = result?.definitions?.[0];
    expect(target?.fileName).toBe(RECEIPT);
    expect(files.get(RECEIPT)!.slice(target!.textSpan.start).startsWith('"orders.receipt"')).toBe(
      true,
    );
  });

  test("an unknown name gets one fix per registered template, the closest first", () => {
    const start = at(RECEIPT, '"order-reciept"') - 1;
    const fixes = plugin().proxy.getCodeFixesAtPosition(RECEIPT, start, start + 15, [2322], {}, {});
    expect(fixes.map((fix) => fix.description)).toEqual([
      'Use the template "order-receipt"',
      'Use the template "order-summary"',
      'Use the template "welcome"',
    ]);
    expect(fixes[0]!.changes[0]!.textChanges[0]).toMatchObject({
      span: { start, length: '"order-reciept"'.length },
      newText: '"order-receipt"',
    });
  });

  test("other strings keep the host's definitions and fixes", () => {
    const { service, proxy } = plugin();
    const position = at(RECEIPT, '"relkit/emails"');
    expect(proxy.getDefinitionAndBoundSpan(RECEIPT, position)).toEqual(
      service.getDefinitionAndBoundSpan(RECEIPT, position),
    );
    expect(proxy.getCodeFixesAtPosition(RECEIPT, position, position + 1, [2307], {}, {})).toEqual(
      service.getCodeFixesAtPosition(RECEIPT, position, position + 1, [2307], {}, {}),
    );
  });

  test("every diagnostic is the same with the plugin removed", () => {
    const { service, proxy } = plugin();
    for (const file of files.keys()) {
      const text = (list: readonly ts.Diagnostic[]) =>
        list.map((entry) => [
          entry.code,
          entry.start,
          ts.flattenDiagnosticMessageText(entry.messageText, "\n"),
        ]);
      expect(text(proxy.getSemanticDiagnostics(file))).toEqual(
        text(service.getSemanticDiagnostics(file)),
      );
      expect(text(proxy.getSyntacticDiagnostics(file))).toEqual(
        text(service.getSyntacticDiagnostics(file)),
      );
    }
  });
});
