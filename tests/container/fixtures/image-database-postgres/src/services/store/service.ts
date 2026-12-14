/** The store of the image test: notes written by the app after its migration ran. */
import { defineDatabase, defineEntity } from "relkit/database";

const Note = defineEntity("Note", (t) => ({ id: t.id(), text: t.string() }));

export const store = defineDatabase({ entities: { notes: Note } });
