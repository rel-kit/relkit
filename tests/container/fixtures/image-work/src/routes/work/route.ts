/** Maps the HTTP endpoint to its owning service's public member. */
import { defineRoute } from "relkit/routes";
import work from "@app/services/work/service.js";

export const POST = defineRoute({ target: work.startWork });
