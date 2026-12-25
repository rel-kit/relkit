/**
 * The database of an imported member that runs outside an invocation (design D13): middleware and a
 * channel guard list the default database and get the one their import is bound to.
 */
import { expect, it } from "vitest";
import { declaredClients } from "../../src/engine/handle-clients.js";
import { createRuntimeHandle, runWithRelkit } from "../../src/engine/runtime-handle.js";
import { recordImportDatabase } from "../../src/services/import-bindings.js";

const NAMES = {
  key: "middleware:signedIn",
  kind: "middleware",
  packageName: "moyasar.signedIn",
  name: "payments.signedIn",
};

it("gives a member the database of its import, and the application's own code the default", () => {
  const main = { name: "main" };
  const ledger = { name: "ledger" };
  const usesDatabase = () => Object.freeze({ databases: ["database"] });
  const [member, own] = [usesDatabase(), usesDatabase()];
  const descriptor = { id: "payments.signedIn", dependencies: member };
  recordImportDatabase([{ ...NAMES, descriptor }], "ledger");
  const handle = createRuntimeHandle({
    services: {},
    invoke: async () => ({}),
    database: main,
    databases: { database: main, ledger },
  });
  const databaseOf = (dependencies: Readonly<Record<string, readonly string[]>>) =>
    runWithRelkit(handle, () => declaredClients("payments.signed-in", dependencies))["database"];

  expect(databaseOf(member)).toBe(ledger);
  expect(databaseOf(own)).toBe(main);
});
