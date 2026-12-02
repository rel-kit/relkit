/** Reads one report. */
import { defineRoute } from "relkit/routes";
import reports from "@app/services/reports/service.js";

export const GET = defineRoute({ target: reports.getReport });
