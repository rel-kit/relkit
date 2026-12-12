import { describe, expect, test } from "bun:test";
import {
  formatBytes,
  formValues,
  templateNode,
  themeField,
  withPreviewScheme,
} from "./template-model";

const schema = {
  type: "object",
  required: ["orderId"],
  properties: {
    orderId: { type: "string" },
    lines: { type: "array" },
    theme: { type: "string", enum: ["light", "dark"] },
  },
};

describe("template model", () => {
  test("reads an email node with its examples in declared order", () => {
    const node = templateNode(
      {
        nodes: [
          {
            kind: "email",
            id: "orders.receipt",
            input: schema,
            examples: [
              { name: "refunded", input: { orderId: "b" } },
              { name: "paid", input: { orderId: "a" } },
            ],
            template: "src/templates/emails/order-receipt.tsx",
          },
        ],
      },
      "email",
      "orders.receipt",
    );
    expect(node?.examples.map((example) => example.name)).toEqual(["refunded", "paid"]);
    expect(templateNode({ nodes: [] }, "pdf", "orders.receipt")).toBeUndefined();
  });

  test("turns an example into form values, objects as JSON text", () => {
    expect(formValues(schema, { orderId: "a", lines: [1] })).toEqual({
      orderId: "a",
      lines: "[\n  1\n]",
    });
  });

  test("finds a theme field that takes light and dark", () => {
    expect(themeField(schema)).toEqual({ light: "light", dark: "dark" });
    expect(themeField({ type: "object", properties: { orderId: { type: "string" } } })).toBe(
      undefined,
    );
  });

  test("pins prefers-color-scheme queries to the preview theme", () => {
    const html =
      "@media (prefers-color-scheme: dark){a{}} @media (prefers-color-scheme:light){b{}}";
    expect(withPreviewScheme(html, "dark")).toBe(
      "@media (min-width: 0px){a{}} @media (max-width: -1px){b{}}",
    );
    expect(withPreviewScheme(html, "light")).toBe(
      "@media (max-width: -1px){a{}} @media (min-width: 0px){b{}}",
    );
  });

  test("formats byte counts", () => {
    expect([formatBytes(812), formatBytes(14_540), formatBytes(1_363_149)]).toEqual([
      "812 B",
      "14.2 KB",
      "1.3 MB",
    ]);
  });
});
