/** Reading the result of a nested `relkit` command among whatever the application prints. */
import { expect, test } from "vitest";
import { nestedResult } from "../src/nested-result.js";

const result = JSON.stringify({
  ok: false,
  diagnostics: [{ code: "RELKIT_ID_INVALID", severity: "error", message: "No." }],
});
const codes = (stdout: string) =>
  nestedResult({ exitCode: 1, stdout }).findings.map(({ failure }) => failure.code);

test("text without a line end before the result does not hide it", () => {
  const read = nestedResult({ exitCode: 1, stdout: `loading…${result}` });
  expect(read.findings).toHaveLength(1);
  expect(read.text).toBe("loading…");
});

test("an error object of the application is output, not the result", () => {
  const logged = JSON.stringify({ error: { code: "ECONNREFUSED", message: "No database." } });
  expect(codes(`${result}\n${logged}`)).toEqual(["RELKIT_ID_INVALID"]);
  expect(nestedResult({ exitCode: 1, stdout: logged })).toEqual({ findings: [], text: logged });
});

test("the result comes before a coded error the application logged after it", () => {
  const logged = JSON.stringify({ error: { code: "RELKIT_SECRET", message: "Logged." } });
  expect(codes(`${result}\n${logged}`)).toEqual(["RELKIT_ID_INVALID"]);
});

test("a diagnostic with a field of another shape keeps its code, and the others stay", () => {
  const diagnostics = [
    { code: "RELKIT_NEW", severity: "fatal", message: "New.", file: { path: "a.ts" } },
    { code: "RELKIT_ID_INVALID", severity: "error", message: "No." },
    { code: "RELKIT_WARN", severity: "warning", message: "Fine." },
  ];
  expect(codes(JSON.stringify({ ok: false, diagnostics }))).toEqual([
    "RELKIT_NEW",
    "RELKIT_ID_INVALID",
  ]);
});
