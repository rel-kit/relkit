/**
 * Contract: a service whose entry's database cannot hold one of its entities does not open, and no
 * migration is written for it. A materialized view off Postgres and any view on a `mongo()` entry
 * fail with `RELKIT_DB_VIEW_DIALECT`; an application entity named `AuditRecord`, or on the table
 * `relkit_audit_records`, fails with `RELKIT_DB_AUDIT_NAME` in a service that audits.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { defineDatabase, defineEntity, defineView, sql } from "../../../src/database/index.js";
import { assertDialectCapabilities } from "../../../src/database/dialect-capabilities.js";
import { openContract, openContractMigrations } from "./harness.js";

const Order = defineEntity("Order", (t) => ({ id: t.id(), customerId: t.string() }));
const DailyCount = defineView(
  "DailyCount",
  (t) => ({ customerId: t.string().primary(), orders: t.integer() }),
  {
    query: sql`select customer_id, count(*) as orders from orders group by customer_id`,
    kind: "materialized",
    reads: [Order],
  },
);
const BigOrder = defineView(
  "BigOrder",
  (t) => ({ id: t.integer().primary(), customerId: t.string() }),
  { query: sql`select id, customer_id from orders`, kind: "view" },
);
const Account = defineEntity("Account", (t) => ({ id: t.id(), plan: t.string() }), {
  audit: true,
});
const AuditRecord = defineEntity("AuditRecord", (t) => ({ id: t.id(), note: t.string() }));
const Trail = defineEntity("Trail", (t) => ({ id: t.id(), note: t.string() }), {
  table: "relkit_audit_records",
});

describe("what a database cannot hold", () => {
  it("refuses a materialized view on SQLite when the service opens", async () => {
    const service = defineDatabase({ entities: { orders: Order, counts: DailyCount } });
    await expect(openContract(service)).rejects.toMatchObject({
      code: "RELKIT_DB_VIEW_DIALECT",
      entity: "DailyCount",
      message: expect.stringContaining("database.default is sqlite()"),
    });
  });

  it("writes no migration for a materialized view on SQLite", async () => {
    const folder = await mkdtemp(join(tmpdir(), "relkit-dialect-"));
    try {
      const service = defineDatabase({ entities: { orders: Order, counts: DailyCount } });
      await expect(
        openContractMigrations(service, join(folder, "migrations"), join(folder, "app.sqlite")),
      ).rejects.toMatchObject({ code: "RELKIT_DB_VIEW_DIALECT" });
      expect(await readdir(folder)).not.toContain("migrations");
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  it("refuses a materialized view on MySQL and any view on MongoDB, and keeps Postgres", () => {
    const entities = { orders: Order, counts: DailyCount };
    expect(() => assertDialectCapabilities(entities, "mysql", "main")).toThrow(
      /RELKIT_DB_VIEW_DIALECT: View DailyCount is materialized, and database.main is mysql\(\)/u,
    );
    expect(() => assertDialectCapabilities(entities, "postgres", "main")).not.toThrow();
    expect(() => assertDialectCapabilities({ big: BigOrder }, "mysql", "main")).not.toThrow();
    expect(() => assertDialectCapabilities({ big: BigOrder }, "mongo", "docs")).toThrow(
      /RELKIT_DB_VIEW_DIALECT: View BigOrder is declared in a service of database.docs, a mongo\(\) entry/u,
    );
  });

  it("refuses an entity that takes the audit trail's name or table in a service that audits", async () => {
    for (const entity of [AuditRecord, Trail])
      await expect(
        openContract(defineDatabase({ entities: { accounts: Account, other: entity } })),
      ).rejects.toMatchObject({ code: "RELKIT_DB_AUDIT_NAME" });
  });

  it("keeps an entity named AuditRecord in a service that does not audit", async () => {
    const opened = await openContract(defineDatabase({ entities: { records: AuditRecord } }));
    try {
      await opened.database.records.insert({ data: { note: "kept" } });
      expect(await opened.database.records.count()).toBe(1);
    } finally {
      await opened.close();
    }
  });
});
