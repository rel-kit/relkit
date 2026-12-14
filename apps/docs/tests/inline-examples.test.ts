import { expect, test } from "bun:test";
import { Migration20261207000000 } from "../examples/inline/add-status.migration.js";
import { Account } from "../examples/inline/account.entity.js";
import { CustomerTotal } from "../examples/inline/customer-total.view.js";
import { Membership } from "../examples/inline/membership.entity.js";
import protectMcp from "../examples/inline/protect-mcp.config.js";
import readReplicas from "../examples/inline/read-replicas.config.js";
import { Project } from "../examples/inline/project.entity.js";
import { tenant } from "../examples/inline/tenant.middleware.js";
import unusedErrors from "../examples/inline/unused-errors.config.js";

test("pages that include examples/inline show descriptors that load", () => {
  expect([protectMcp.kind, readReplicas.kind, unusedErrors.kind]).toEqual(["app", "app", "app"]);
  expect(tenant.kind).toBe("middleware");
  for (const entity of [Account, CustomerTotal, Membership, Project]) expect(entity).toBeDefined();
  expect(typeof Migration20261207000000).toBe("function");
});
