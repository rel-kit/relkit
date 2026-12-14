/** Accepts a report in a raw handler, through the job's own trigger. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  POST: {
    id: "reports.direct",
    dependencies: { jobs: ["reports.buildJob"] },
    handler: async (request, relkit) => {
      const input = (await request.json()) as {
        readonly name: string;
        readonly lines: string[];
        readonly flaky: boolean;
      };
      return Response.json(await relkit.jobs.reports.buildJob.trigger(input), { status: 202 });
    },
  },
});
