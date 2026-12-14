/** Starts an order export from a raw handler that lists the job it triggers, and answers 202 with the run. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: {
    dependencies: { jobs: ["orders.exportOrders"] },
    handler: async (request, relkit) => {
      const input = (await request.json()) as { readonly since: string };
      const run = await relkit.jobs.orders.exportOrders.trigger(input);
      return Response.json(run, { status: 202 });
    },
  },
});
