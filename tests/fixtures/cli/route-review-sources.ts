/** Defines concrete public SDK source used by grouped route admission acceptance; descriptors retain plain TypeScript authoring. */

/** Native function source with a deliberately non-path-shaped input contract. */
export const routeReviewFunction = `
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
export const example = defineFunction({ input: s.object({ value: s.string() }),
  output: s.object({ value: s.string() }), handler: async ({ value }) => ({ value }) });`;

/** One public service boundary listing the function by name. */
export const routeReviewService = `
import { defineService } from "relkit/services";
export const users = defineService({ functions: ["users.example"] });`;

/** Route imports: the route map factory and the SDK request-mapping type. */
export const routeReviewPrefix = `import { defineRoutes, http, type RouteMapOptions } from "relkit/routes";`;
