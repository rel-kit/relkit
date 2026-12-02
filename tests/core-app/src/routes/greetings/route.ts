/** Greets over HTTP through the greeting service. */
import { defineRoute } from "relkit/routes";
import greeting from "@app/services/greeting/service.js";

export const POST = defineRoute({ target: greeting.greet });
