/** Stores a document under its name. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";
import documents from "../buckets/documents.bucket.js";

export default defineFunction({
  id: "documents.put",
  input: z.object({ name: z.string(), text: z.string(), contentType: z.string().optional() }),
  output: z.object({ stored: z.boolean() }),
  dependencies: { buckets: { documents } },
  handler: async ({ name, text, contentType }, context) => {
    const bytes = new TextEncoder().encode(text);
    const stored = await context.buckets.documents
      .put(`documents/${name}`, bytes, { contentType: contentType ?? "text/plain" })
      .then(
        () => true,
        () => false,
      );
    return { stored };
  },
});
