/** A document entity with an embedding and its vector index, and a search that returns the five nearest documents of one organization, each with its distance. */
import { defineDatabase, defineEntity, type Database } from "relkit/database";

export const Document = defineEntity(
  "Document",
  (t) => ({
    id: t.id(),
    content: t.text(),
    organizationId: t.string(),
    // Written by a task after the row is saved; null until then.
    embedding: t.vector(1536).nullable(),
  }),
  {
    indexes: [
      { on: "embedding", type: "vector", distance: "cosine", filterBy: ["organizationId"] },
    ],
  },
);

export const database = defineDatabase({ entities: { documents: Document } });

/** In a function, pass `context.database`. */
export function searchDocuments(
  db: Database<typeof database>,
  organizationId: string,
  vector: readonly number[],
) {
  return db.documents.findNearest({
    field: "embedding",
    to: vector,
    where: { organizationId },
    limit: 5,
  });
}
