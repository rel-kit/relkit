/** Scaffolds name the descriptors they refer to, so a written file imports no other descriptor (design D10). */
import { expect, test } from "vitest";
import { normalizeArtifactName } from "../../src/scaffolding/add-name.js";
import { serviceRouteSource } from "../../src/scaffolding/render-route-sources.js";
import { referenceName } from "../../src/scaffolding/scaffold-names.js";

test("a reference is the service and the word in camelCase, or a dotted ID spelled as its name", () => {
  const service = normalizeArtifactName("order-desk");
  expect(referenceName(service, { binding: "priceOrder" })).toBe("orderDesk.priceOrder");
  expect(referenceName(service, { id: "price-order", binding: "price" })).toBe(
    "orderDesk.priceOrder",
  );
  expect(referenceName(service, { id: "orders.price-order", binding: "price" })).toBe(
    "orders.priceOrder",
  );
});

test("a service route is a defineRoutes map naming its functions", () => {
  expect(serviceRouteSource({ GET: "orders.getOrder", POST: "orders.createOrder" })).toBe(
    `import { defineRoutes } from "relkit/routes";

export const routes = defineRoutes({
  GET: "orders.getOrder",
  POST: "orders.createOrder",
});
`,
  );
});
