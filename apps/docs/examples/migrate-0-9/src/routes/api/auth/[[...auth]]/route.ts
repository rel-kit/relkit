import { defineRoutes } from "relkit/routes";
import { auth } from "../../../../services/auth/service.js";

export const routes = defineRoutes({
  ALL: {
    handler: auth.handler,
  },
});
