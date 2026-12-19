/**
 * `context.props` values (design D6): the given props are validated against the export's schema with
 * its defaults applied, an export without props gives an empty object, and a malformed value fails
 * with `ExportPropsInvalidError` naming the prop.
 */
import { describe, expect, it } from "vitest";
import { Effect } from "effect";
import { defineFunction } from "../../src/functions/index.js";
import { SchemaValidatorLive } from "../../src/schema/standard-schema-effect.js";
import { s } from "../../src/schema/index.js";
import {
  defineService,
  exportService,
  resolveExportPropsEffect,
} from "../../src/services/index.js";

const charge = defineFunction({ input: s.string(), output: s.string(), handler: (id) => id });
const moyasar = defineService({ id: "moyasar", functions: { charge } });
const exported = exportService(moyasar, {
  props: s.object({ currency: s.string().default("SAR"), sandbox: s.boolean() }),
});

describe("resolveExportPropsEffect", () => {
  it("applies the schema's defaults", () =>
    Effect.gen(function* () {
      const props = yield* resolveExportPropsEffect(exported, { sandbox: true });
      expect(props).toEqual({ currency: "SAR", sandbox: true });
      expect(Object.isFrozen(props)).toBe(true);
    }).pipe(Effect.provide(SchemaValidatorLive), Effect.runPromise));

  it("gives an empty object without a schema", () =>
    Effect.gen(function* () {
      expect(yield* resolveExportPropsEffect(exportService(moyasar), undefined)).toEqual({});
    }).pipe(Effect.provide(SchemaValidatorLive), Effect.runPromise));

  it("names the prop a malformed value is at", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(resolveExportPropsEffect(exported, { sandbox: "yes" }));
      expect(error._tag).toBe("ExportPropsInvalidError");
      expect(error.message).toBe("The props of moyasar are invalid at sandbox.");
    }).pipe(Effect.provide(SchemaValidatorLive), Effect.runPromise));

  it("reports a missing required prop", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(resolveExportPropsEffect(exported, undefined));
      expect(error.message).toContain("sandbox");
    }).pipe(Effect.provide(SchemaValidatorLive), Effect.runPromise));
});
