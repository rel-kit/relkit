/** Calculates a total over HTTP. */
import { defineRoute } from "relkit/routes";
import totals from "@app/services/totals/service.js";

export const POST = defineRoute({ target: totals.total });
