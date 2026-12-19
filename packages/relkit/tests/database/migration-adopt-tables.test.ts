/**
 * The statements `--adopt-tables` writes (design D15, task 5.7): the renames come before the rest of
 * the diff, so a new table's foreign key can name an adopted table under its new name, and `down`
 * renames back last. Without the flag the old table's drop leaves the migration.
 */
import { describe, expect, it } from "vitest";
import { adoptTables, keepTables } from "../../src/database/migration-adopt-tables.js";

const adoption = [{ table: "pay_payments", from: "payments" }];
const diff = {
  up: [
    'create table "pay_payments" ("id" serial primary key, "amount" int not null);',
    'create table "pay_refunds" ("id" serial primary key, "payment_id" int not null);',
    'alter table "pay_refunds" add constraint "pay_refunds_payment_id_foreign" foreign key ("payment_id") references "pay_payments" ("id");',
    'drop table if exists "payments" cascade;',
  ],
  down: ['drop table if exists "pay_payments" cascade;', 'drop table if exists "pay_refunds";'],
};

describe("adoptTables", () => {
  it("renames the adopted table before a statement that names it", () => {
    const { up, down } = adoptTables("postgres", adoption, diff);
    expect(up).toEqual([
      'alter table "payments" rename to "pay_payments";',
      'alter table "pay_payments" rename constraint "payments_pkey" to "pay_payments_pkey";',
      'create table "pay_refunds" ("id" serial primary key, "payment_id" int not null);',
      diff.up[2],
    ]);
    expect(down.at(-1)).toBe('alter table "pay_payments" rename to "payments";');
    expect(down).toContain('drop table if exists "pay_refunds";');
  });
});

describe("keepTables", () => {
  it("leaves the old table out of the migration", () => {
    const { up } = keepTables("postgres", adoption, diff);
    expect(up).toEqual(diff.up.slice(0, 3));
  });
});
