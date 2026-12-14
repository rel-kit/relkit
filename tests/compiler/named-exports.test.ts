/**
 * Descriptors are named exports under their word (design D2; "Descriptors are named exports"). Both
 * export findings are warnings and never change a stored ID.
 */
import { describe, expect, test } from "bun:test";
import { checkConventions } from "../../packages/cli/src/compiler/conventions.ts";
import type { ExtractedDescriptor } from "../../packages/cli/src/compiler/discovery/extract.ts";
import { file, idsOf, service } from "./name-form-harness.ts";

const root = "src/services/orders";
const path = `${root}/functions/get-order.function.ts`;
const codes = (descriptor: object, exportName: string) =>
  checkConventions(descriptor, path, {
    projectRoot: "/workspace/app",
    exportName,
    exportKind: exportName === "default" ? "default" : "named",
  }).map(({ code, message, suggestion }) => ({ code, message, suggestion }));
const getOrder = { kind: "function", id: "unbound.get-order" };

/** The same descriptor file as a default export. */
function asDefault(extracted: ExtractedDescriptor): ExtractedDescriptor {
  return {
    ...extracted,
    exportName: "default",
    exportKind: "default",
    reference: { ...extracted.reference, exportName: "default" },
  };
}

describe("descriptors are named exports", () => {
  test("a named export under its word has no export finding", () => {
    expect(
      codes(getOrder, "getOrder").filter(({ code }) => code.startsWith("RELKIT_EXPORT")),
    ).toEqual([]);
  });

  test("a default export is RELKIT_EXPORT_DEFAULT and names export const getOrder", () => {
    const found = codes(getOrder, "default").filter(({ code }) => code === "RELKIT_EXPORT_DEFAULT");
    expect(found).toHaveLength(1);
    expect(found[0]!.suggestion).toContain("export const getOrder");
  });

  test("an export with another name is RELKIT_EXPORT_NAME; the name stays orders.getOrder", () => {
    const found = codes(getOrder, "fetchOrder").filter(({ code }) => code === "RELKIT_EXPORT_NAME");
    expect(found).toHaveLength(1);
    expect(found[0]!.message).toContain("fetchOrder");
    const { ids } = idsOf([service(false, []), file("function", path, "fetchOrder")]);
    expect(ids[path]).toBe("orders.getOrder");
  });

  test("the retired default-export convention is no longer reported", () => {
    expect(codes(getOrder, "getOrder").map(({ code }) => code)).not.toContain(
      "RELKIT_CONVENTION_EXPORT",
    );
  });

  test("a service exported as orders has no export finding", () => {
    const found = checkConventions({ kind: "service", id: "orders" }, `${root}/service.ts`, {
      exportName: "orders",
      exportKind: "named",
    }).filter(({ code }) => code.startsWith("RELKIT_EXPORT"));
    expect(found).toEqual([]);
  });

  test("in a service with member maps, a named and a default export keep one stored ID", () => {
    const named = file("function", `${root}/functions/create-order.function.ts`, "createOrder");
    const before = idsOf([service(true, [named]), named]).ids;
    const after = idsOf([service(true, [named]), asDefault(named)]).ids;
    expect(after[named.source.file]).toBe(before[named.source.file]!);
    expect(before[named.source.file]).toBe("orders.create-order");
  });
});
