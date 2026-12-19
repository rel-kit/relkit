/** Serves Moyasar's webhook; the package suggests this route to every importer. */
import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({ POST: "moyasar.handleWebhook" });
