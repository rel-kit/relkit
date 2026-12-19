/** Tries to write an imported entity, which the application may not do, and returns the error's code. */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";

export const tamper = defineFunction({
  input: s.object({ id: s.number() }),
  output: s.object({ code: s.string() }),
  dependencies: { databases: ["database"] },
  handler: async ({ id }, context) => {
    const repository = context.database.paymentsPayments as unknown as {
      update(args: object): Promise<unknown>;
    };
    try {
      await repository.update({ where: { id }, data: { amount: 0 } });
      return { code: "written" };
    } catch (error) {
      return { code: String((error as { readonly code?: unknown }).code) };
    }
  },
});
