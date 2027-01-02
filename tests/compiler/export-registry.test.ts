/**
 * The registry lines of an exported service (design D6, D7): `props` from `props.ts` and one
 * `Relkit.Names.Hooks` entry per hook file, read from those modules; a service without `export.ts`
 * adds nothing.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportRegistry } from "../../packages/cli/src/compiler/context-registry-exports.ts";

const root = mkdtempSync(join(tmpdir(), "relkit-export-registry-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

/** Writes one file under the temporary project. */
function write(path: string, text = ""): void {
  mkdirSync(join(root, path, ".."), { recursive: true });
  writeFileSync(join(root, path), text);
}

describe("exportRegistry", () => {
  test("a project without export.ts adds nothing", () => {
    write("src/services/orders/service.ts");
    write("src/services/orders/props.ts");
    expect(exportRegistry(root, join(root, ".relkit/generated"))).toEqual({ props: [], hooks: [] });
  });

  test("types props and hooks from their own modules", () => {
    write("src/services/moyasar/export.ts");
    write("src/services/moyasar/props.ts");
    write("src/services/moyasar/hooks/get-customer.hook.ts");
    write("src/services/moyasar/hooks/receipt-note.hook.ts");
    const registry = exportRegistry(root, join(root, ".relkit/generated"));
    expect(registry.props).toEqual([
      '    readonly props: import("relkit/services").ExportPropsOutput<typeof import("../../src/services/moyasar/props.js").props>;',
    ]);
    expect(registry.hooks).toEqual([
      "    namespace Names {",
      "      interface Hooks {",
      '        readonly "moyasar.getCustomer": typeof import("../../src/services/moyasar/hooks/get-customer.hook.js").getCustomer;',
      '        readonly "moyasar.receiptNote": typeof import("../../src/services/moyasar/hooks/receipt-note.hook.js").receiptNote;',
      "      }",
      "    }",
    ]);
  });
  test("names a multi-word service by its folder in camelCase", () => {
    write("src/services/pub-settings/export.ts");
    write("src/services/pub-settings/hooks/format-name.hook.ts");
    expect(exportRegistry(root, join(root, ".relkit/generated")).hooks).toContain(
      '        readonly "pubSettings.formatName": typeof import("../../src/services/pub-settings/hooks/format-name.hook.js").formatName;',
    );
  });
});
