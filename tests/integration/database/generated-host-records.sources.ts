/** Function, service and route source fixtures of the records probe, in plain TypeScript authoring APIs. */
export const generatedRecordsSources = {
  "src/services/records/service.ts": `/** Exposes the records probe through the ordinary native service boundary without acquiring its database. */
import { defineService } from "relkit/services";
import probe from "./functions/probe.function.js";
export default defineService({ functions: { probe } });
`,
  "src/services/records/functions/probe.function.ts": `/** Dispatches controlled database acceptance modes and returns the record count. */
import { defineFunction } from "relkit/functions";
import { s as z } from "relkit/schema";
export default defineFunction({
  // Mutation modes exercise commit, rollback and numeric precision; read only counts.
  input: z.object({ mode: z.union([z.literal("write"), z.literal("rollback"), z.literal("read"), z.literal("numeric")]) }),
  // The numeric field belongs only to its probe mode.
  output: z.object({ count: z.number(), numeric: z.number().optional() }),
  /**
   * Executes one validated fixture mode through the invocation's database.
   * @param input - Closed probe mode.
   * @param context - Database context owned by the generated host.
   * @returns Record count and the numeric observation of its mode.
   */
  handler: async ({ mode }, context) => {
    let numeric: number | undefined;
    if (mode === "numeric") {
      const sample = await context.database.samples.insert({ data: { value: 1e20 } });
      await context.database.samples.update({ where: { id: sample.id }, data: { value: -1e100 } });
      numeric = (await context.database.samples.findOne({ where: { id: sample.id } }))?.value;
    }
    if (mode === "write") await context.database.records.insert({ data: { value: "kept" } });
    if (mode === "rollback") {
      try {
        await context.database.transaction(async (transaction) => {
          await transaction.records.insert({ data: { value: "rolled back" } });
          throw new Error("fixture rollback");
        });
      } catch (error) {
        if (!(error instanceof Error) || error.message !== "fixture rollback") throw error;
      }
    }
    return { count: (await context.database.records.findMany()).length,
      ...(numeric === undefined ? {} : { numeric }) };
  },
});
`,
  "src/routes/records/route.ts": `/** Mounts the public records probe as one native POST route through its service facade. */
import { defineRoute } from "relkit/routes";
import records from "@app/services/records/service.js";
export const POST = defineRoute({ target: records.probe });
`,
} as const;
