/**
 * The hooks of `importService` on a built export (design D7): a hook's handler gets the clients its
 * own `dependencies` list, typed from the application's registry, and nothing it does not list.
 */
import type { ExportHook, ExportedService, ExportedServiceDescriptor } from "relkit/services";
import type { ListServiceDescriptor } from "relkit/services";
import type { ObjectInput, ObjectOutput, Schema, StringSchema } from "relkit/schema";
import { importService } from "relkit/services";

type Order = Schema<
  ObjectInput<{ orderId: StringSchema }>,
  ObjectOutput<{ orderId: StringSchema }>
>;
type Email = Schema<ObjectInput<{ email: StringSchema }>, ObjectOutput<{ email: StringSchema }>>;
type Contract = {
  formatVersion: 1;
  package: { name: "@acme/pay"; version: "1.0.0" };
  relkit: "1.4.1";
  service: "pay";
  description: null;
  members: { function: [{ name: "pay.charge"; exposure: "public" }] };
  requirements: [];
  drivers: [];
  env: [];
  props: null;
  hooks: {};
  entities: [];
  middleware: [];
  mounts: [];
  siblings: [];
  messages: {};
};
type Hooks = {
  readonly getCustomer: ExportHook<Order, Email, false>;
  readonly note: ExportHook<Order, StringSchema, true>;
};
type Descriptor = ListServiceDescriptor<string, readonly ["pay.charge"], [], [], []>;
declare const pay: ExportedService<
  Contract,
  ExportedServiceDescriptor<Descriptor, undefined, Hooks>
>;

importService(pay, {
  hooks: {
    getCustomer: {
      dependencies: { functions: ["moyasar.charge"] },
      handler: async ({ orderId }, relkit) => {
        const email: string = await relkit.functions.moyasar.charge(orderId);
        // @ts-expect-error a hook reaches only what its dependencies list
        await relkit.functions.moyasar.refund(orderId);
        return { email };
      },
    },
    note: { handler: async (input, _relkit, next) => next(input) },
  },
});

importService(pay, {
  hooks: { getCustomer: { handler: ({ orderId }) => ({ email: orderId }) } },
});

// @ts-expect-error a hook without a default is required
importService(pay, { hooks: { note: { handler: () => "x" } } });

importService(pay, {
  hooks: {
    getCustomer: { handler: ({ orderId }) => ({ email: orderId }) },
    // @ts-expect-error the export declares no such hook
    other: { handler: () => "x" },
  },
});
