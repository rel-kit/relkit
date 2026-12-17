/**
 * `exportService` and `exportService.hook` (design D1, D6, D7): the result is frozen and branded, keeps
 * what the author declared and nothing of the service's members, and malformed options are rejected
 * with a message that names the option.
 */
import { describe, expect, test } from "vitest";
import { Effect, Exit, pipe } from "effect";
import { defineFunction } from "../../src/functions/index.js";
import { s } from "../../src/schema/index.js";
import {
  defineService,
  exportHookEffect,
  exportService,
  exportServiceEffect,
  isExportedService,
} from "../../src/services/index.js";

const charge = defineFunction({ input: s.string(), output: s.string(), handler: (id) => id });
const moyasar = defineService({ id: "moyasar", functions: { charge } });
const getCustomer = exportService.hook({
  description: "Returns the customer to charge.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});
const receiptNote = exportService.hook({
  description: "Returns the note printed on a receipt.",
  input: s.object({ orderId: s.string() }),
  output: s.string(),
  default: () => "Thank you",
});

describe("exportService.hook", () => {
  test("is frozen and keeps its schemas and default", async () => {
    expect(Object.isFrozen(getCustomer)).toBe(true);
    expect(getCustomer).toMatchObject({ kind: "export-hook", default: undefined });
    expect(await receiptNote.default({ orderId: "o1" })).toBe("Thank you");
  });

  test.each([
    [undefined, "exportService.hook takes an options object."],
    [{ input: s.string(), output: s.string() }, "needs a description"],
    [{ description: "x", output: s.string() }, "needs an input schema"],
    [{ description: "x", input: s.string(), output: 1 }, "needs an output schema"],
    [{ description: "x", input: s.string(), output: s.string(), default: 1 }, "must be a function"],
  ])("rejects %j", (options, message) => {
    // @ts-expect-error malformed on purpose
    expect(() => exportService.hook(options)).toThrow(message);
  });

  test("fails in Effect with ServiceValidationError", () => {
    const exit = pipe(exportHookEffect({}), Effect.flip, Effect.runSyncExit);
    expect(Exit.isSuccess(exit) && exit.value._tag).toBe("ServiceValidationError");
  });
});

describe("exportService", () => {
  test("returns a frozen, branded export of the service", () => {
    const props = s.object({ currency: s.string() });
    const exported = exportService(moyasar, {
      description: "Card payments.",
      props,
      hooks: { getCustomer, receiptNote },
      database: { drivers: ["postgres"] },
      dev: { props: { currency: "SAR" }, hooks: { getCustomer: () => ({ email: "a@b.c" }) } },
    });
    expect(Object.isFrozen(exported)).toBe(true);
    expect(isExportedService(exported)).toBe(true);
    expect(exported.service).toBe(moyasar);
    expect(exported).toMatchObject({
      kind: "exported-service",
      description: "Card payments.",
      props,
      database: { drivers: ["postgres"] },
    });
    expect(Object.keys(exported.hooks)).toEqual(["getCustomer", "receiptNote"]);
    expect(Object.isFrozen(exported.dev)).toBe(true);
  });

  test("defaults to no props, hooks or development values", () => {
    const exported = exportService(moyasar);
    expect(exported).toMatchObject({ props: undefined, hooks: {}, dev: {} });
    expect(isExportedService(moyasar)).toBe(false);
    expect(isExportedService(null)).toBe(false);
  });

  test.each([
    [{}, "exportService takes the service of its folder"],
    [moyasar, "The options of exportService must be an object.", []],
    [moyasar, 'exportService does not take "routes"', { routes: [] }],
    [moyasar, "description of exportService must be a string", { description: 1 }],
    [moyasar, "props of exportService must be a schema", { props: {} }],
    [moyasar, "hooks of exportService must be an object", { hooks: [] }],
    [moyasar, 'The hook "x" must be declared', { hooks: { x: { input: s.string() } } }],
    [moyasar, "database option of exportService must be an object", { database: 1 }],
    [moyasar, "must list at least one driver", { database: { drivers: [] } }],
    [moyasar, 'lists "oracle"', { database: { drivers: ["oracle"] } }],
    [moyasar, "dev option of exportService must be an object", { dev: 1 }],
    [moyasar, "dev.props must be an object", { dev: { props: 1 } }],
    [moyasar, "dev.hooks must be an object", { dev: { hooks: 1 } }],
    [moyasar, 'dev.hooks has "x"', { dev: { hooks: { x: () => 1 } } }],
    [
      moyasar,
      "dev.hooks.getCustomer must be a function",
      { hooks: { getCustomer }, dev: { hooks: { getCustomer: 1 } } },
    ],
  ])("rejects %#", (service, message, options = {}) => {
    // @ts-expect-error malformed on purpose
    expect(() => exportService(service, options)).toThrow(message);
  });

  test("accepts an empty database option", () => {
    expect(exportService(moyasar, { database: {} }).database).toEqual({});
  });

  test("fails in Effect with ServiceValidationError", () => {
    const exit = pipe(exportServiceEffect({}), Effect.flip, Effect.runSyncExit);
    expect(Exit.isSuccess(exit) && exit.value._tag).toBe("ServiceValidationError");
  });
});
