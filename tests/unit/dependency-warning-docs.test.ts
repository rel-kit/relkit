import { describe, expect, test } from "bun:test";
import { diagnosticDocsUrl } from "../../packages/relkit/src/diagnostics/codes/index.js";
import { dependencyWarningLines } from "../../packages/relkit/src/provider/dependency-warning.js";

describe("dependency warning docs link", () => {
  test("matches the catalog's page for the untested-version code", () => {
    const lines = dependencyWarningLines({
      code: "RELKIT_DEPENDENCY_VERSION_UNTESTED",
      package: "langchain",
      installedVersion: "1.7.0",
      testedThrough: "1.6.8",
      supportedRange: ">=1.6.0 <2",
      install: "bun add langchain@1.6.8",
    } as Parameters<typeof dependencyWarningLines>[0]);
    expect(lines.at(-1)).toBe(`  docs: ${diagnosticDocsUrl("RELKIT_DEPENDENCY_VERSION_UNTESTED")}`);
  });
});
