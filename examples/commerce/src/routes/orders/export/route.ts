/**
 * Accepts an order export through the public orders service and returns its durable
 * run receipt. The service owns the job descriptor; this route owns HTTP transport.
 */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: {
    id: "orders.export",
    dependencies: { jobs: ["orders.exportOrders"] },
    handler: async (request, relkit) => {
      const input = (await request.json()) as { readonly orderIds: string[] };
      const run = await relkit.jobs.orders.exportOrders.trigger(input);
      return Response.json(run, { status: 202 });
    },
  },
});
