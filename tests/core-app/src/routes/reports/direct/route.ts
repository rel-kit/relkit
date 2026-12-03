/** Accepts a report in a raw handler, through the job's own trigger. */
import { defineRoute } from "relkit/routes";
import reports from "@app/services/reports/service.js";

export const POST = defineRoute({
  id: "reports.direct",
  handler: async (request) => {
    const input = (await request.json()) as {
      readonly name: string;
      readonly lines: string[];
      readonly flaky: boolean;
    };
    return Response.json(await reports.buildReport.trigger(input), { status: 202 });
  },
});
