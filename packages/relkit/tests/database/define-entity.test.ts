/**
 * Checks `defineEntity` at run time: the field callback runs once, relations stay unresolved, the
 * table name and options are recorded, and invalid declarations fail with a message that says what
 * to write instead.
 */
import { expect, test } from "vitest";
import { defineEntity } from "../../src/database/index.js";
import { entityRuntimeOf, isEntity } from "../../src/database/define-entity.js";

test("records fields, table, keys and leaves relations unresolved", () => {
  let resolved = 0;
  const User = defineEntity(
    "OrderItem",
    (t) => ({
      id: t.id(),
      email: t.string().unique().column("email_address"),
      owner: () => {
        resolved += 1;
        return t.belongsTo(User);
      },
      ...t.timestamps(),
    }),
    { uniques: [["email", "owner"]] },
  );
  const runtime = entityRuntimeOf(User);
  expect(isEntity(User)).toBe(true);
  expect(runtime.table).toBe("order_items");
  expect(runtime.columns).toBe("snake_case");
  expect(runtime.uniques).toEqual([["email", "owner"]]);
  expect(Object.keys(runtime.fields)).toEqual(["id", "email", "owner", "createdAt", "updatedAt"]);
  expect(resolved).toBe(0);
  expect((runtime.fields.email as { spec: object }).spec).toMatchObject({
    kind: "string",
    unique: true,
    column: "email_address",
  });
  expect(Object.isFrozen(User)).toBe(true);
});

test("rejects a missing primary key, a field not built with t, and unknown options", () => {
  expect(() => defineEntity("NoKey", (t) => ({ name: t.string() }))).toThrow("needs a primary key");
  expect(() => defineEntity("Raw", () => ({ id: "integer" }) as never)).toThrow("is not a field");
  expect(() => defineEntity("Old", (t) => ({ id: t.id() }), { override: {} } as never)).toThrow(
    'unknown option "override"',
  );
  expect(() =>
    defineEntity("Bad", (t) => ({ id: t.id() }), { uniques: [["missing"]] } as never),
  ).toThrow('names no field "missing"');
  expect(() =>
    defineEntity("Keep", (t) => ({ id: t.id() }), { columns: "camel" } as never),
  ).toThrow("columns must be");
});

test("names default tables and accepts preserve", () => {
  expect(entityRuntimeOf(defineEntity("Category", (t) => ({ id: t.id() }))).table).toBe(
    "categories",
  );
  expect(entityRuntimeOf(defineEntity("Box", (t) => ({ id: t.id() }))).table).toBe("boxes");
  const kept = defineEntity("Kept", (t) => ({ id: t.id() }), {
    table: "kept",
    columns: "preserve",
  });
  expect(entityRuntimeOf(kept)).toMatchObject({ table: "kept", columns: "preserve" });
});
