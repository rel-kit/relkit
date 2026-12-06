/** The Database tab reads named attributes only: no parameter value, client or credential reaches it. */
import { expect, test } from "bun:test";
import { databaseCalls } from "./database-calls";
import { databaseServices } from "./database-services";

test("database calls keep operation, entity, label, counts and statement text, and drop everything else", () => {
  const calls = databaseCalls([
    { name: "relkit.invoke.orders.create", spanId: "f" },
    {
      name: "relkit.database.insert",
      spanId: "a",
      durationMs: 4,
      attributes: {
        "db.operation.name": "insert",
        "relkit.database.entity": "Order",
        "relkit.database.profile": "default",
        "relkit.database.creates": 1,
        "db.query.parameters": "secret-parameter-value",
        "db.connection_string": "postgres://user:password@host/db",
      },
      events: [
        {
          name: "db.statement",
          attributes: {
            "db.query.text": 'insert into "orders" ("number") values (?)',
            "relkit.database.duration_ms": 2,
            "db.query.parameters": "A-1",
          },
        },
      ],
    },
    { name: "relkit.database.insert", spanId: "a" },
  ]);
  expect(calls).toEqual([
    {
      spanId: "a",
      operation: "insert",
      database: "default",
      entity: "Order",
      outcome: "ok",
      durationMs: 4,
      counts: { creates: 1 },
      statements: [
        { text: 'insert into "orders" ("number") values (?)', durationMs: 2, failed: false },
      ],
    },
  ]);
  const shown = JSON.stringify(calls);
  for (const hidden of ["secret-parameter-value", "password", "A-1"])
    expect(shown).not.toContain(hidden);
});

test("database services read entities, or a Drizzle service's tables, and no connection value", () => {
  const services = databaseServices([
    { id: "app", kind: "app" },
    {
      id: "database",
      capability: {
        kind: "database",
        opensFrom: "database",
        url: "postgres://user:password@host/db",
        entities: [
          {
            name: "orders",
            entity: "Order",
            table: "orders",
            fields: [{ name: "id", kind: "integer", primary: true, unique: true }],
            methods: ["overdue"],
          },
        ],
      },
    },
  ]);
  expect(services).toEqual([
    {
      id: "database",
      entry: "default",
      module: "relkit/database",
      entities: [
        {
          repository: "orders",
          entity: "Order",
          table: "orders",
          fields: [{ name: "id", kind: "integer", primary: true, unique: true }],
          methods: ["overdue"],
        },
      ],
    },
  ]);
  expect(JSON.stringify(services)).not.toContain("password");
});
