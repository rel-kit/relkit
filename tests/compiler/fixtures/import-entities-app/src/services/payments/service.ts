/** Mounts the moyasar export, with its entities, as payments. */
import { moyasar } from "@acme/moyasar";
import { importService } from "relkit/services";

export const payments = importService(moyasar, {
  hooks: {
    // Runs as application code: it reads the application's customers.
    customerOf: {
      dependencies: { databases: ["database"] },
      handler: async ({ orderId }, relkit) => {
        // The application may not write the import's tables, from a hook either.
        if (orderId === "tamper") {
          const repository = relkit.database.paymentsPayments as unknown as {
            insert(args: object): Promise<unknown>;
          };
          try {
            await repository.insert({ data: { orderId, amount: 100, email: "x" } });
            return { email: "written" };
          } catch (error) {
            return { email: String((error as { readonly code?: unknown }).code) };
          }
        }
        const customer = await relkit.database.customers.findOne({ where: { orderId } });
        return { email: customer?.email ?? "unknown" };
      },
    },
  },
});
