/**
 * The database a handler of an import gets (design D13). The binding belongs to the member, not to
 * its name, so a second application in the process with a `payments.charge` of its own keeps its own
 * database, whichever of the two loaded last. A hook is the application's code and gets the default
 * database, also when an entity of the package shares its word.
 */
import { describe, expect, it } from "vitest";
import { defineEntity } from "../../src/database/index.js";
import { createContext } from "../../src/engine/context.js";
import { defineFunction } from "../../src/functions/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/index.js";
import { s } from "../../src/schema/index.js";
import {
  attachExportMembers,
  bindImportDatabases,
  defineService,
  exportService,
  importedMembersOf,
  importService,
  importsAmong,
} from "../../src/services/index.js";

const usesDatabase = { databases: ["database"] };
const charge = defineFunction({
  input: s.object({}),
  output: s.object({}),
  dependencies: usesDatabase as never,
  handler: async () => ({}),
});
const Customer = defineEntity("Customer", (t) => ({ id: t.id("uuid") }));
const customers = exportService.hook({
  description: "The customers.",
  input: s.object({}),
  output: s.object({}),
});
const exported = attachExportMembers(
  exportService(defineService({ functions: ["moyasar.charge"] }), { hooks: { customers } }),
  [
    { name: "moyasar.charge", kind: "function", module: { charge } },
    { name: "moyasar.customers", kind: "entity", module: { Customer } },
  ],
);

const main = { name: "main" };
const ledger = { name: "ledger" };

/** The database a bound function gets from an application that runs both database services. */
function databaseOf(descriptor: object, databases: object = { database: main, ledger }): unknown {
  const { id, dependencies } = descriptor as { readonly id: string; readonly dependencies: never };
  const base = { signal: AbortSignal.timeout(1_000), database: main, databases };
  return (createContext(base, { ownerId: id, dependencies }) as { database?: unknown }).database;
}

/** An application that imports the export as `payments`, bound to its database service `ledger`. */
function importingApplication() {
  const imported = importService(exported, {
    hooks: { customers: { dependencies: usesDatabase, handler: async () => ({}) } },
  } as never);
  const members = importedMembersOf(imported, "payments");
  for (const member of members) bindDescriptorIdentity(member.descriptor, member.name);
  const candidate = { entry: "ledger", driver: "sqlite", isDefault: true };
  const issues = bindImportDatabases(importsAmong(members.map((member) => member.descriptor)), [
    { ...candidate, name: "ledger", service: {} },
  ]);
  expect(issues).toEqual([]);
  const named = (key: string) => members.find((member) => member.key === key)!.descriptor;
  return { charge: named("function:charge"), customers: named("hook:customers") };
}

/** An application with a `payments.charge` of its own. */
function owningApplication() {
  const own = defineFunction({
    id: "payments.charge",
    input: s.object({}),
    output: s.object({}),
    dependencies: usesDatabase,
    handler: async () => ({}),
  } as never);
  bindDescriptorIdentity(own, "payments.charge");
  return own;
}

describe("the database of an import's handlers", () => {
  it("is the bound one for a member, and the default one for a hook named like an entity", () => {
    const app = importingApplication();
    expect(databaseOf(app.charge)).toBe(ledger);
    expect(databaseOf(app.customers)).toBe(main);
  });

  it("is each application's own when two run in one process, whichever loaded last", () => {
    const first = importingApplication();
    const own = owningApplication();
    expect([databaseOf(first.charge), databaseOf(own)]).toEqual([ledger, main]);

    const second = importingApplication();
    expect([databaseOf(own), databaseOf(second.charge)]).toEqual([main, ledger]);
  });

  it("is refused when the bound one is not open", () => {
    expect(() => databaseOf(importingApplication().charge, { database: main })).toThrow(
      '"payments.charge" is bound to the database service "ledger", which is not open.',
    );
    // An application without the import's database service still runs its own `payments.charge`.
    expect(databaseOf(owningApplication(), { database: main })).toBe(main);
  });
});
