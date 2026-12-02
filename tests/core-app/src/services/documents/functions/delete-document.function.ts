/** Removes a document. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import documents from "../buckets/documents.bucket.js";

export default defineFunction({
  id: "documents.delete",
  input: z.object({ name: z.string() }),
  output: z.object({ present: z.boolean() }),
  dependencies: { buckets: { documents } },
  handler: async ({ name }, context) => {
    await context.buckets.documents.delete(`documents/${name}`);
    return { present: await context.buckets.documents.exists(`documents/${name}`) };
  },
});
