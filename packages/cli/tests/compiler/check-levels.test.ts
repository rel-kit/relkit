/** The level of each `relkit check` rule decides how its findings are reported (design D14). */
import { expect, it } from "@effect/vitest";
import type { Diagnostic } from "relkit/diagnostics";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyCheckLevels,
  checkBooleanDiagnostics,
  checkRuleOf,
} from "../../src/compiler/check-levels.js";
import { readCheck } from "../../src/compiler/config-loader-optional.js";

const finding = (code: string, file = "src/services/orders/functions/get-order.function.ts") =>
  ({ code, severity: "warning", message: code, file }) satisfies Diagnostic;
const levels = (check: unknown) => readCheck(check, []);
const severities = (diagnostics: readonly Diagnostic[]) =>
  diagnostics.map(({ code, severity }) => `${code}:${severity}`);

it("maps each code to its rule", () => {
  expect(checkRuleOf("RELKIT_DEPRECATED_DEPENDENCY_MAP")).toBe("deprecated");
  expect(checkRuleOf("RELKIT_EXPORT_DEFAULT")).toBe("deprecated");
  expect(checkRuleOf("RELKIT_ID_FORMAT")).toBe("idFormat");
  expect(checkRuleOf("RELKIT_FUNCTION_ERROR_UNUSED")).toBe("unusedErrors");
  expect(checkRuleOf("RELKIT_GRAPH_CYCLE")).toBeUndefined();
});

it("strict mode fails on an older form, and the default only warns", () => {
  const older = [finding("RELKIT_DEPRECATED_DEPENDENCY_MAP")];
  expect(severities(applyCheckLevels(older, levels({ deprecated: "error" })))).toEqual([
    "RELKIT_DEPRECATED_DEPENDENCY_MAP:error",
  ]);
  expect(severities(applyCheckLevels(older, undefined))).toEqual([
    "RELKIT_DEPRECATED_DEPENDENCY_MAP:warning",
  ]);
});

it("never fails the application for a dependency's older form", () => {
  const dependency = finding("RELKIT_DEPRECATED_DEPENDENCY_MAP", "node_modules/pkg/index.ts");
  expect(severities(applyCheckLevels([dependency], levels({ deprecated: "error" })))).toEqual([
    "RELKIT_DEPRECATED_DEPENDENCY_MAP:warning",
  ]);
});

it("reports nothing for a rule that is off, and leaves other codes alone", () => {
  const found = [finding("RELKIT_NAME_COLLISION"), finding("RELKIT_GRAPH_CYCLE")];
  expect(severities(applyCheckLevels(found, levels({ nameCollision: "off" })))).toEqual([
    "RELKIT_GRAPH_CYCLE:warning",
  ]);
});

it("keeps a stored ID as a warning while every other older form fails", () => {
  const found = [finding("RELKIT_ID_FORMAT"), finding("RELKIT_EXPORT_DEFAULT")];
  const check = levels({ deprecated: "error", idFormat: "warn" });
  expect(severities(applyCheckLevels(found, check))).toEqual([
    "RELKIT_ID_FORMAT:warning",
    "RELKIT_EXPORT_DEFAULT:error",
  ]);
});

it("reads the earlier boolean as warn and reports it as deprecated at the setting", () => {
  const directory = mkdtempSync(join(tmpdir(), "relkit-check-levels-"));
  const config = join(directory, "relkit.config.ts");
  writeFileSync(config, "export default defineApp({\n  check: { unusedErrors: true },\n});\n");
  const reported = checkBooleanDiagnostics(levels({ unusedErrors: true }), directory, config);
  expect(reported).toMatchObject([
    { code: "RELKIT_DEPRECATED_CHECK_BOOLEAN", file: "relkit.config.ts", line: 2, column: 12 },
  ]);
  expect(reported[0]?.message).toContain('"warn"');
  expect(checkBooleanDiagnostics(levels({ unusedErrors: "warn" }), directory, config)).toEqual([]);
  expect(applyCheckLevels(reported, levels({ deprecated: "off" }))).toEqual([]);
  rmSync(directory, { recursive: true, force: true });
});
