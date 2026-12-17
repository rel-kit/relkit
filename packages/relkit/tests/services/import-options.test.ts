/**
 * What an import is given (design D7, D9, D12 and D19; tasks 3.7 to 3.12): props, hooks, variables
 * and access rules are checked when `service.ts` loads; hooks become private functions; references
 * written as descriptors are renamed; every function that takes a context sees the package's names;
 * the context keeps the dependency guard and holds only the import's variables.
 */
import { describe, expect, it } from "vitest";
import { defineEnv, envVar } from "../../src/config/index.js";
import { DependencyAccessError } from "../../src/engine/dependency-errors.js";
import { defineError, defineFunction } from "../../src/functions/index.js";
import { s } from "../../src/schema/index.js";
import { attachExportContract } from "../../src/services/export-contract.js";
import {
  attachExportMembers,
  defineService,
  exportService,
  importService,
  importedMembersOf,
  withImportedEnv,
} from "../../src/services/index.js";
import { packageContext } from "../../src/services/import-context.js";

const declined = defineError({ data: s.object({ reason: s.string() }), message: "Declined" });
const seen: unknown[] = [];
const charge = defineFunction({
  input: s.object({ amount: s.number() }),
  output: s.object({ id: s.string() }),
  errors: [declined],
  access: { allow: () => true },
  onBefore: async (_input: unknown, context: unknown) => {
    seen.push((context as { readonly cache: Record<string, unknown> }).cache["moyasar"]);
  },
  handler: async () => ({ id: "ch_1" }),
});
const getCustomer = exportService.hook({
  description: "The customer.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
const describeHook = exportService.hook({
  description: "The line.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  default: ({ orderId }) => `Payment for ${orderId}`,
});
const asyncProps = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: async (value: unknown) => ({ value }),
  },
} as const;

/** A built export with one function, one error and two hooks. */
function built(props?: object) {
  const exported = attachExportMembers(
    exportService(defineService({ functions: ["moyasar.charge"] }), {
      description: "Payments.",
      hooks: { getCustomer, describe: describeHook },
      ...(props === undefined ? {} : { props: props as never }),
    }),
    [
      { name: "moyasar.charge", kind: "function", module: { charge } },
      { name: "moyasar.declined", kind: "error", module: { declined } },
    ],
  );
  attachExportContract(exported, {
    formatVersion: 1,
    package: { name: "@acme/moyasar", version: "1.2.0" },
    env: [{ name: "MOYASAR_SECRET_KEY", type: "secret-string", sensitive: true, required: true }],
  } as never);
  return exported;
}

const hooks = { getCustomer: { handler: async () => ({ email: "a@b.c" }) } };

describe("importService options", () => {
  it("checks props, hooks, variables and access when service.ts loads", () => {
    expect(() => importService(built(asyncProps))).toThrow(
      expect.objectContaining({ _tag: "ImportPropsAsyncError" }),
    );
    expect(() =>
      importService(built(s.object({ callbackUrl: s.string() })), { hooks } as never),
    ).toThrow(expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_PROPS_INVALID" }));
    expect(() => importService(built())).toThrow(
      expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_HOOK_MISSING", hook: "getCustomer" }),
    );
    for (const options of [
      { hooks: { ...hooks, missing: hooks.getCustomer } },
      { hooks: { getCustomer: async () => ({ email: "a@b.c" }) } },
      { hooks, access: { refund: { roles: ["admin"] } } },
      { hooks, env: { OTHER: envVar.secret("X") } },
    ])
      expect(() => importService(built(), options as never)).toThrow(
        expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_OPTION_INVALID" }),
      );
  });

  it("makes each hook a private function, with next only where a default exists", async () => {
    const calls: unknown[] = [];
    const members = importedMembersOf(
      importService(built(), {
        hooks: {
          ...hooks,
          describe: {
            handler: async (input: never, _relkit: unknown, next: (value: never) => unknown) => {
              calls.push(typeof next);
              return next(input);
            },
          },
        },
      } as never),
      "payments",
    );
    const byKey = new Map(members.map((member) => [member.key, member]));
    expect(byKey.get("hook:getCustomer")).toMatchObject({ kind: "function" });
    expect(byKey.get("hook:getCustomer")?.name).toBe("payments.getCustomer");
    const describeFn = byKey.get("hook:describe")!.descriptor as {
      readonly handler: (input: unknown, context: unknown) => Promise<unknown>;
    };
    expect(await describeFn.handler({ orderId: "o-1" }, {})).toBe("Payment for o-1");
    expect(calls).toEqual(["function"]);
  });

  it("renames references written as descriptors and joins the access rules", async () => {
    const members = importedMembersOf(
      importService(built(), { hooks, access: { charge: { roles: ["admin"] } } } as never),
      "payments",
    );
    const instance = members.find((member) => member.key === "function:charge")!.descriptor as {
      readonly declaredErrors: readonly string[];
      readonly access: { readonly roles: readonly string[]; readonly allow: () => unknown };
      readonly onBefore: (input: unknown, context: unknown) => Promise<void>;
    };
    expect(instance.declaredErrors).toEqual(["payments.declined"]);
    expect(instance.access.roles).toEqual(["admin"]);
    expect(await instance.access.allow()).toBe(true);
    // A lifecycle hook reads the context in the package's names, as the handler does.
    seen.length = 0;
    await instance.onBefore({}, { cache: { payments: "client" } });
    expect(seen).toEqual(["client"]);
  });

  it("keeps the guard and limits env to the import's variables", () => {
    const view = {
      map: new Map([["moyasar", "payments"]]),
      service: "payments",
      packageService: "moyasar",
      props: { payments: "kept" },
      variables: [{ name: "MOYASAR_SECRET_KEY", source: "MOYASAR_LIVE_KEY", required: true }],
      hooks: [],
    };
    const context = packageContext(
      {
        cache: new Proxy(
          { payments: "client" },
          {
            get: (target, key) => {
              if (typeof key === "string" && !Object.hasOwn(target, key))
                throw new DependencyAccessError("cache", key);
              return Reflect.get(target, key);
            },
          },
        ),
        env: { MOYASAR_LIVE_KEY: "sk_live", SHOP_NAME: "Acme" },
      },
      view,
    ) as {
      readonly cache: Record<string, unknown>;
      readonly env: Record<string, unknown>;
      readonly props: Record<string, unknown>;
    };
    expect(context.cache["moyasar"]).toBe("client");
    expect(() => context.cache["orders"]).toThrow(DependencyAccessError);
    expect(context.env).toEqual({ MOYASAR_SECRET_KEY: "sk_live" });
    expect(context.env["SHOP_NAME"]).toBeUndefined();
    expect(context.props).toEqual({ payments: "kept" });
  });

  it("adds the import's variables to the application's env and refuses a shared one", () => {
    const members = importedMembersOf(
      importService(built(), {
        hooks,
        env: { MOYASAR_SECRET_KEY: envVar.secret("MOYASAR_LIVE_KEY") },
      } as never),
      "payments",
    );
    const descriptors = members.map((member) => member.descriptor);
    const joined = withImportedEnv(defineEnv({}), descriptors);
    expect(Object.keys(joined.shape)).toEqual(["MOYASAR_LIVE_KEY"]);
    expect(() =>
      withImportedEnv(defineEnv({ MOYASAR_LIVE_KEY: envVar.string() }), descriptors),
    ).toThrow(expect.objectContaining({ code: "RELKIT_SERVICE_IMPORT_CONFLICT" }));
  });
});
