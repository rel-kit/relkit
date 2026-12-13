/** Maps the HTTP endpoint to its owning service's public member. */
import { defineRoute } from "relkit/routes";
import billing from "@app/services/billing/service.js";

export const POST = defineRoute({ target: billing.renderInvoice });
