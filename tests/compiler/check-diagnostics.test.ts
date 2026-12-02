/**
 * Pins every diagnostic of the route-module and event-source checks: its code, file, position,
 * message and suggestion, for a project on TypeScript 5.9 and one on TypeScript 7.
 */
import { beforeAll, describe, expect, test } from "bun:test";
import { checkFixture, type PinnedDiagnostic } from "./check-diagnostics-fixture.js";
import { CHECK_DIAGNOSTIC_SOURCES } from "./check-diagnostics-sources.js";
import recorded from "./fixtures/check-diagnostics.json";

/** Recorded from the in-process TypeScript program that reported them before `tsc` did. */
const CHECK_DIAGNOSTICS = recorded as readonly (readonly [
  file: string,
  diagnostics: readonly (readonly [at: string, code: string, message: string, hint?: string])[],
])[];

const key = (entry: PinnedDiagnostic) =>
  JSON.stringify([
    entry.at,
    entry.code,
    entry.message,
    ...(entry.suggestion === undefined ? [] : [entry.suggestion]),
  ]);

for (const version of ["5.9", "7"] as const) {
  describe(`a project on TypeScript ${version}`, () => {
    let found = new Map<string, readonly string[]>();
    beforeAll(async () => {
      const checked = await checkFixture(version);
      expect(checked.version).toStartWith(`${version}.`);
      found = new Map([...checked.byFile].map(([file, entries]) => [file, entries.map(key)]));
    }, 60_000);

    for (const [file, diagnostics] of CHECK_DIAGNOSTICS) {
      for (const diagnostic of diagnostics) {
        test(`${file}:${diagnostic[0]} ${diagnostic[2]}`, () => {
          expect(found.get(file) ?? []).toContain(JSON.stringify(diagnostic));
        });
      }
      test(`${file} reports nothing else`, () => {
        expect([...(found.get(file) ?? [])].sort()).toEqual(
          diagnostics.map((diagnostic) => JSON.stringify(diagnostic)).sort(),
        );
      });
    }

    const reported = new Set(CHECK_DIAGNOSTICS.map(([file]) => file));
    for (const file of Object.keys(CHECK_DIAGNOSTIC_SOURCES)) {
      if (reported.has(file)) continue;
      test(`${file} reports nothing`, () => {
        expect(found.get(file) ?? []).toEqual([]);
      });
    }
  });
}
