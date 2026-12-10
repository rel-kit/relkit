/** A relkit/database service with an enum column, and a function that writes and counts its rows. */
import { defineDatabase, defineEntity } from "relkit/database";
import { defineFunction } from "relkit/functions";
import { defineRoute } from "relkit/routes";
import { s } from "relkit/schema";

export const Item = defineEntity("Item", (t) => ({
  id: t.id(),
  title: t.string(),
  status: t.enum(["open", "closed"]),
}));

export const database = defineDatabase({ entities: { items: Item } });

/** Inserts one item and returns how many the database holds. */
export const addItem = defineFunction({
  input: s.object({ title: s.string() }),
  output: s.object({ count: s.number() }),
  handler: async ({ title }, context) => {
    const items = (context as unknown as { database: { items: any } }).database.items;
    await items.insert({ data: { title, status: "open" } });
    return { count: await items.count({}) };
  },
});

/** A route, which every test application has. */
export const route = defineRoute({ handler: () => Response.json({ ok: true }) });
