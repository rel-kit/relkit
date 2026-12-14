/** Pure manifest projection preserves route/middleware bindings and real grouped source contracts. */
import {
  GENERATOR_VERSION,
  MANIFEST_VERSION,
  RUNTIME_INTEGRATION_PLAN_FILE,
  RUNTIME_INTEGRATION_PLAN_VERSION,
} from "relkit/contracts";
import type { RegistrationPlan } from "relkit/graph";
import type { RuntimeManifest } from "relkit/runtime-hono";
import { normalizeId as normalizeOrderId } from "../../../examples/commerce/src/routes/transforms/orders/normalize-id.transform.ts";
import { orderAuth } from "../../../examples/commerce/src/routes/middleware/order-auth.middleware.ts";
import { routes as exportRoutes } from "../../../examples/commerce/src/routes/orders/export/route.ts";
import { routes as ordersRoutes } from "../../../examples/commerce/src/routes/orders/route.ts";

/**
 * Binds native route handlers without registering service-internal functions as HTTP handlers.
 * @param plan - Authoritative compiled route plan.
 * @returns An identity-matched manifest with unchanged policies.
 */
export function commerceHttpManifest(plan: RegistrationPlan): RuntimeManifest {
  return {
    contractVersion: MANIFEST_VERSION,
    generatorVersion: GENERATOR_VERSION,
    graphHash: plan.graphHash,
    activationFingerprint: {
      graphHash: plan.graphHash,
      manifestHash: "sha256:commerce-http-manifest",
      runtimeIntegrationsPlanHash: "sha256:commerce-http-runtime-integrations",
    },
    runtimeIntegrationsPlan: {
      version: RUNTIME_INTEGRATION_PLAN_VERSION,
      fileName: RUNTIME_INTEGRATION_PLAN_FILE,
      graphHash: plan.graphHash,
    },
    functions: {},
    routes: {
      "orders.export": { handler: exportRoutes.POST.handler },
      // The generated manifest binds every route descriptor; this one carries a response option.
      "route.post.orders": ordersRoutes.POST,
    },
    middleware: {
      "order-auth": {
        path: orderAuth.path,
        handler: async (
          _context: Parameters<typeof orderAuth.handler>[0],
          next: Parameters<typeof orderAuth.handler>[1],
        ) => next(),
      },
    },
    requestTransforms: { "orders.normalize-id": normalizeOrderId.schema },
  };
}
