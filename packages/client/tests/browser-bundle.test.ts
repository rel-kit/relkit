import { resolve } from "node:path";
import { expect, test } from "bun:test";
import { analyzeBrowserBundle } from "../scripts/browser-bundle.ts";

test("the browser entries bundle without Effect, Node modules or an adapter's server half", async () => {
  const report = await analyzeBrowserBundle();
  expect(report.forbiddenImports).toEqual([]);
  expect(report.modules).toBeGreaterThan(0);
}, 60_000);

test("the server entries of the push adapters leave the browser halves out", async () => {
  const packages = resolve(import.meta.dir, "../../../integrations/packages");
  const result = await Bun.build({
    entrypoints: ["fcm", "onesignal"].flatMap((name) =>
      ["index.ts", "runtime/index.ts"].map((entry) => resolve(packages, name, "src", entry)),
    ),
    target: "node",
    external: ["relkit/*"],
  });
  const code = (await Promise.all(result.outputs.map((output) => output.text()))).join("\n");
  expect(code).toContain("ONESIGNAL_IDENTITY_KEY");
  expect(code).not.toMatch(/firebase\/messaging"|cdn\.onesignal\.com/u);
}, 60_000);
