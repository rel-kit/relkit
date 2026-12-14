/** Reads a document with its metadata and the names beside it. */
import { defineFunction } from "relkit/functions";
import { z } from "zod";

export const get = defineFunction({
  id: "get",
  input: z.object({ name: z.string() }),
  output: z.object({
    text: z.string().nullable(),
    contentType: z.string().nullable(),
    names: z.array(z.string()),
  }),
  dependencies: { buckets: ["documents.objects"] },
  handler: async ({ name }, context) => {
    const key = `documents/${name}`;
    const bytes = await context.buckets.documents.objects.get(key);
    const head = await context.buckets.documents.objects.head(key);
    return {
      text: bytes === undefined ? null : new TextDecoder().decode(bytes),
      contentType: head?.contentType ?? null,
      names: [...(await context.buckets.documents.objects.list("documents/"))],
    };
  },
});
