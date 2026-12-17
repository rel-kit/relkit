/**
 * An import's props and hooks at run time (design D6, D7; tasks 3.7–3.9): props are validated with
 * defaults applied, a required hook without an implementation is named, an implementation replaces the
 * default, and `next` runs the default with validated input and output.
 */
import { describe, expect, it } from "vitest";
import { s } from "../../src/schema/index.js";
import { defineService, exportService } from "../../src/services/index.js";
import type { ImportRecord } from "../../src/services/import-records.js";
import { importHookClient, importProps } from "../../src/services/import-runtime.js";

const exported = exportService(defineService({ functions: [] }), {
  props: s.object({ currency: s.string().default("SAR"), callbackUrl: s.string() }),
  hooks: {
    getCustomer: exportService.hook({
      description: "Returns the customer of an order.",
      input: s.object({ orderId: s.string() }),
      output: s.object({ email: s.string() }),
    }),
    describe: exportService.hook({
      description: "Returns the receipt line.",
      input: s.object({ orderId: s.string() }),
      output: s.string(),
      default: ({ orderId }) => `Payment for ${orderId}`,
    }),
  },
});

function record(options: Readonly<Record<string, unknown>>): ImportRecord {
  return { name: "payments", packageName: "moyasar", exported, options, map: new Map() };
}

describe("import props", () => {
  it("applies the schema's defaults", () => {
    expect(importProps(record({ props: { callbackUrl: "https://x" } }))).toEqual({
      currency: "SAR",
      callbackUrl: "https://x",
    });
  });

  it("names a missing prop", () => {
    expect(() => importProps(record({ props: {} }))).toThrow(
      expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID" }),
    );
  });
});

describe("import hooks", () => {
  it("names a required hook without an implementation", async () => {
    await expect(
      importHookClient(record({}), "getCustomer", undefined)({ orderId: "o" }),
    ).rejects.toMatchObject({ code: "RELKIT_SERVICE_IMPORT_HOOK_MISSING" });
  });

  it("falls back to the default", async () => {
    expect(await importHookClient(record({}), "describe", undefined)({ orderId: "o" })).toBe(
      "Payment for o",
    );
  });

  it("gives an implementation next, which runs the default", async () => {
    const hooks = {
      describe: {
        handler: async (
          input: { orderId: string },
          _relkit: unknown,
          next: (v: unknown) => Promise<string>,
        ) => `${await next(input)} (paid)`,
      },
    };
    expect(await importHookClient(record({ hooks }), "describe", undefined)({ orderId: "o" })).toBe(
      "Payment for o (paid)",
    );
  });

  it("rejects an output the schema refuses", async () => {
    const hooks = { getCustomer: { handler: async () => ({ email: 1 }) } };
    await expect(
      importHookClient(record({ hooks }), "getCustomer", undefined)({ orderId: "o" }),
    ).rejects.toThrow(/payments.getCustomer got an output/);
  });
});
