/** Removes a document. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const deleteDocument = defineFunction({
  input: z.object({ name: z.string() }),
  output: z.object({ present: z.boolean() }),
  dependencies: { buckets: ["documents.objects"] },
  handler: async ({ name }, context) => {
    await context.buckets.documents.objects.delete(`documents/${name}`);
    return { present: await context.buckets.documents.objects.exists(`documents/${name}`) };
  },
});
