import { defineRoutes, type RouteMapOptions } from "relkit/routes";

const get: RouteMapOptions["GET"] = { target: "orders.getOrder", successStatus: 200 };

export const routes = defineRoutes({ GET: get });
