/**
 * Types of `exportService` and `exportService.hook` (design D6, D7): a hook's default is typed from
 * its schemas and decides whether the hook is optional, `dev` values are typed from `props` and the
 * declared hooks, and the props output is what `context.props` will read.
 */
import { defineFunction } from "relkit/functions";
import { s } from "relkit/schema";
import {
  defineService,
  exportService,
  type ExportHookImplementation,
  type ExportPropsInput,
  type ExportPropsOutput,
} from "relkit/services";

const charge = defineFunction({ input: s.string(), output: s.string(), handler: (id) => id });
const moyasar = defineService({ id: "moyasar", functions: { charge } });

const getCustomer = exportService.hook({
  description: "Returns the customer to charge.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
const noDefault: undefined = getCustomer.default;
void noDefault;

const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  default: ({ orderId }) => `Order ${orderId}`,
});
const fallback: (input: { orderId: string }) => string | Promise<string> = receiptNote.default;
void fallback;

exportService.hook({
  description: "x",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  // @ts-expect-error the default returns the output type
  default: () => 1,
});

const props = s.object({ currency: s.string(), sandbox: s.boolean().optional() });
const exported = exportService(moyasar, {
  props,
  hooks: { getCustomer, receiptNote },
  dev: {
    props: { currency: "SAR" },
    hooks: { getCustomer: async ({ orderId }) => ({ email: `${orderId}@example.com` }) },
  },
});
const service: typeof moyasar = exported.service;
void service;
const output: ExportPropsOutput<typeof exported.props> = { currency: "SAR" };
const currency: string = output.currency;
void currency;
const none: ExportPropsInput<undefined> = {};
void none;

const implementation: ExportHookImplementation<typeof getCustomer> = async ({ orderId }) => ({
  email: orderId,
});
void implementation;

exportService(moyasar, {
  props,
  // @ts-expect-error a dev prop has the schema's type
  dev: { props: { currency: 1 } },
});
exportService(moyasar, {
  hooks: { getCustomer },
  // @ts-expect-error a dev hook returns the hook's output
  dev: { hooks: { getCustomer: () => ({ name: "x" }) } },
});
// @ts-expect-error drivers are known dialects
exportService(moyasar, { database: { drivers: ["oracle"] } });
// @ts-expect-error the first argument is a service
exportService(charge);

// Without an `export.ts` the registry declares no props, so no handler has them.
defineFunction({
  input: s.string(),
  output: s.string(),
  handler: (id, context) => {
    // @ts-expect-error `props` is only on the context of an exported service
    void context.props;
    return id;
  },
});
