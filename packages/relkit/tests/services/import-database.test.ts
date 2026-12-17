/**
 * The database service an import is bound to at startup (design D11 and D13, task 5.2): the driver
 * comes from the application's resolved entry, whose adapter names it, so an export that runs only
 * on SQLite binds to the SQLite service and not to the `default: true` one on another driver.
 */
import { describe, expect, it } from "vitest";
import { chooseImportDatabase, driverOf } from "../../src/services/index.js";
import { defineApp } from "../../src/app/define-app.js";
import { defineEnv } from "../../src/config/index.js";
import { sqlite } from "../../src/database/index.js";

describe("driverOf", () => {
  it("reads the driver from the adapter of a resolved entry", () => {
    const app = defineApp({ id: "shop", env: defineEnv({}), database: { default: sqlite() } });
    const profiles = (app as unknown as { database: { profiles: Record<string, unknown> } })
      .database.profiles;
    expect(driverOf(profiles["default"])).toBe("sqlite");
  });

  it("names no driver for a missing profile", () => {
    expect(driverOf(undefined)).toBeUndefined();
  });
});

describe("chooseImportDatabase", () => {
  const databases = [
    { name: "documents", entry: "documents", driver: "mongo", isDefault: true },
    { name: "ledger", entry: "ledger", driver: "sqlite", isDefault: false },
  ];

  it("binds to the only service on a driver the export runs on, over the default one", () => {
    expect(
      chooseImportDatabase("payments", "@acme/moyasar", undefined, ["sqlite"], databases),
    ).toBe(databases[1]);
  });

  it("asks for an entry when several services fit and none is the default", () => {
    const both = databases.map((database) => ({ ...database, isDefault: false }));
    const chosen = chooseImportDatabase("payments", "@acme/moyasar", undefined, [], both);
    expect(chosen).toMatchObject({ code: "RELKIT_CONNECTION_REQUIRED", service: "payments" });
  });
});
