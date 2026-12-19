/**
 * `importService` instances (design D8, task 3.1): each import defines its members again under its
 * own name, two imports of one export share no member object, and the export's own descriptors stay
 * unbound.
 */
import { describe, expect, it } from "vitest";
import { defineCache } from "../../src/cache/index.js";
import { defineError, defineFunction } from "../../src/functions/index.js";
import {
  getDescriptorIdentity,
  isUnboundIdentityValue,
} from "../../src/invocation/identity-resolve.js";
import { defineTask } from "../../src/jobs/index.js";
import { s } from "../../src/schema/index.js";
import { attachExportContract } from "../../src/services/export-contract.js";
import {
  attachExportMembers,
  defineService,
  exportService,
  importService,
  importedMembersOf,
} from "../../src/services/index.js";

const charge = defineFunction({
  input: s.object({ amount: s.number() }),
  output: s.object({ id: s.string() }),
  dependencies: { cache: ["moyasar.idempotency"] },
  errors: ["moyasar.declined"],
  handler: async () => ({ id: "ch_1" }),
});
const idempotency = defineCache({ key: s.string(), value: s.string(), ttl: "1h" });
const declined = defineError({ data: s.object({ reason: s.string() }), message: "Declined" });
const settle = defineTask({
  version: "1",
  input: s.object({}),
  output: s.object({}),
  handler: async () => ({}),
});
const exported = attachExportMembers(
  exportService(defineService({ functions: ["moyasar.charge"] })),
  [
    { name: "moyasar.charge", kind: "function", module: { charge } },
    { name: "moyasar.idempotency", kind: "cache", module: { idempotency } },
    { name: "moyasar.declined", kind: "error", module: { declined } },
    { name: "moyasar.settle", kind: "task", module: { settle } },
  ],
);

describe("importService", () => {
  it("makes new members under each import's name", () => {
    const payments = importedMembersOf(importService(exported), "payments");
    const eu = importedMembersOf(importService(exported), "paymentsEu");
    expect(payments.map((member) => member.name)).toEqual([
      "payments.idempotency",
      "payments.declined",
      "payments.charge",
      "payments.settle",
    ]);
    expect(eu.map((member) => member.name)[0]).toBe("paymentsEu.idempotency");
    const originals = new Set<object>([charge, idempotency, declined, settle]);
    for (const [index, member] of payments.entries()) {
      expect(member.descriptor).not.toBe(eu[index]!.descriptor);
      expect(originals.has(member.descriptor)).toBe(false);
    }
    const instance = payments.find((member) => member.kind === "function")!.descriptor as {
      readonly id: string;
      readonly dependencies: { readonly cache: readonly string[] };
      readonly declaredErrors: readonly string[];
    };
    expect(instance.id).toBe("payments.charge");
    expect(instance.dependencies.cache).toEqual(["payments.idempotency"]);
    expect(instance.declaredErrors).toEqual(["payments.declined"]);
  });

  it("leaves the export's own descriptors unbound", () => {
    importedMembersOf(importService(exported), "payments");
    for (const original of [charge, idempotency, declined, settle])
      expect(isUnboundIdentityValue(getDescriptorIdentity(original))).toBe(true);
  });

  it("refuses an export that was not built", () => {
    expect(() => importService(exportService(defineService({ functions: [] })))).toThrow(
      /relkit build/,
    );
  });

  it("refuses a contract of an unknown format", () => {
    const later = attachExportMembers(exportService(defineService({ functions: [] })), []);
    attachExportContract(later, { formatVersion: 2 } as never);
    expect(() => importService(later)).toThrow(
      expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_CONTRACT_VERSION" }),
    );
  });
});
