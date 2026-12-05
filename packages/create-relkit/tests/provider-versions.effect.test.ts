import { expect, it } from "@effect/vitest";
import { Effect } from "effect";
import { buildCatalogProvider } from "../src/build-catalog.js";

it.effect("missing provider metadata fails rather than borrowing the app version", () =>
  Effect.sync(() => {
    expect(() => buildCatalogProvider("@relkit/unknown")).toThrow("no concrete version");
  }),
);
