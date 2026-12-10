/**
 * A database service's entity files are public: other services and routes may import
 * `entities/<name>.entity.ts` and `entities/<name>.entities.ts`, the name `relkit auth generate`
 * writes `auth.entities.ts` under; any other file of the service stays private.
 */
import { expect, it } from "@effect/vitest";
import type { ApplicationSourceLayer } from "relkit/contracts";
import { allowedSourceDependency } from "../../src/compiler/normalize-boundary-policy.js";

const service = (name: string): ApplicationSourceLayer => ({
  kind: "service",
  service: {
    layout: "grouped",
    name,
    root: `/app/src/services/${name}`,
    boundary: `/app/src/services/${name}/service.ts`,
    relative: `src/services/${name}`,
  },
});
const database = service("database");
const files = "/app/src/services/database";

it("lets another service and a route import entity files of either name", () => {
  for (const from of [service("trips"), { kind: "routes" } as const])
    for (const file of ["entities/trip.entity.ts", "entities/trips.entities.ts"])
      expect(allowedSourceDependency(from, database, `${files}/${file}`)).toBe(true);
});

it("keeps every other file of the database service private", () => {
  for (const file of ["helpers.ts", "entities/nested/trip.entity.ts", "entities/trips.ts"])
    expect(allowedSourceDependency(service("trips"), database, `${files}/${file}`)).toBe(false);
});
