/**
 * An exported service at run time in its own project (design D6, D7): the export is found by its
 * service's bound name, also for a two-word service; `props` is read on use with defaults applied; a
 * hook call takes a replacement, then `dev.hooks`, then the default, and a hook with none fails with
 * `RELKIT_SERVICE_EXPORT_DEV_VALUE`.
 */
import { describe, expect, it } from "vitest";
import { defineFunction } from "../../src/functions/index.js";
import { bindDescriptorIdentity } from "../../src/invocation/identity-bind.js";
import { s } from "../../src/schema/index.js";
import { defineService, exportService } from "../../src/services/index.js";
import {
  exportHookClient,
  exportedServiceOf,
  withExportProps,
} from "../../src/services/export-runtime.js";

const charge = defineFunction({ input: s.string(), output: s.string(), handler: (id) => id });
const gateway = defineService({ functions: { charge } });
const exported = exportService(gateway, {
  props: s.object({ currency: s.string().default("SAR"), sandbox: s.boolean() }),
  hooks: {
    customer: exportService.hook({
      description: "The customer of an order.",
      input: s.string(),
      output: s.string(),
    }),
    note: exportService.hook({
      description: "The receipt note.",
      input: s.string(),
      output: s.string(),
      default: () => "Thank you",
    }),
    refund: exportService.hook({
      description: "The refund reason.",
      input: s.string(),
      output: s.string(),
    }),
  },
  dev: { props: { sandbox: true }, hooks: { customer: async (id: string) => `${id}@dev` } },
});
bindDescriptorIdentity(gateway, "payment-gateway");

describe("exported service at run time", () => {
  it("finds a two-word service by its name", () => {
    expect(exportedServiceOf("paymentGateway.charge")).toBe(exported);
    expect(exportedServiceOf("orders.charge")).toBeUndefined();
  });

  it("reads props on use, with defaults", () => {
    const context = withExportProps({}, "payment-gateway.settle") as { props?: unknown };
    expect(context.props).toEqual({ currency: "SAR", sandbox: true });
    expect(withExportProps({}, "orders.settle")).not.toHaveProperty("props");
  });

  it("calls a replacement, then dev.hooks, then the default", async () => {
    expect(
      await exportHookClient("paymentGateway.customer", (id: string) => `${id}@test`)("o"),
    ).toBe("o@test");
    expect(await exportHookClient("paymentGateway.customer", undefined)("o")).toBe("o@dev");
    expect(await exportHookClient("paymentGateway.note", undefined)("o")).toBe("Thank you");
  });

  it("fails a hook with no development value", async () => {
    await expect(exportHookClient("paymentGateway.refund", undefined)("o")).rejects.toMatchObject({
      code: "RELKIT_SERVICE_EXPORT_DEV_VALUE",
    });
  });
});
