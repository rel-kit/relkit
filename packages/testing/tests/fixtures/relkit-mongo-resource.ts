/** A relkit/database service of a mongo() entry, and a function that writes and counts its documents. */
import { defineDatabase, defineEntity } from "relkit/database";
import { defineFunction } from "relkit/functions";
import { defineRoute } from "relkit/routes";
import { z } from "relkit/schema";

export const Note = defineEntity("Note", (t) => ({ id: t.id("objectId"), title: t.string() }));

export const database = defineDatabase({ entities: { notes: Note } });

/** Inserts one note and returns how many the database holds. */
export const addNote = defineFunction({
  input: z.object({ title: z.string() }),
  output: z.object({ count: z.number() }),
  handler: async ({ title }, context) => {
    const notes = (context as unknown as { database: { notes: any } }).database.notes;
    await notes.insert({ data: { title } });
    return { count: await notes.count({}) };
  },
});

/** A route, which every test application has. */
export const route = defineRoute({ handler: () => Response.json({ ok: true }) });
