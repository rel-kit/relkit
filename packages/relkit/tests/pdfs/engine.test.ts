/** Server start fails with RELKIT_PDF_ENGINE_MISSING unless the pinned takumi-pdf is installed. */
import { describe, expect, test } from "vitest";
import { PageNumber, TotalPages } from "../../src/pdfs/components.ts";
import {
  ensurePdfEngine,
  PdfEngineMissingError,
  TAKUMI_PDF_VERSION,
} from "../../src/pdfs/runtime.ts";
import { PdfEngineNotLoadedError } from "../../src/pdfs/runtime-errors.ts";

describe("ensurePdfEngine", () => {
  test("the pin is the version the spike chose", () => {
    expect(TAKUMI_PDF_VERSION).toBe("0.22.2");
  });

  test("a missing engine names the supported version and the install command", async () => {
    const error = await ensurePdfEngine(undefined).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PdfEngineMissingError);
    expect(error).toMatchObject({
      code: "RELKIT_PDF_ENGINE_MISSING",
      supported: "0.22.2",
      installed: undefined,
    });
    expect((error as Error).message).toContain("takumi-pdf is not installed");
    expect((error as PdfEngineMissingError).failure.fix?.text).toContain(
      "npm install takumi-pdf@0.22.2",
    );
  });

  test("another version names the installed and the supported version", async () => {
    const error = await ensurePdfEngine("0.21.0").catch((caught: unknown) => caught);
    expect(error).toMatchObject({ code: "RELKIT_PDF_ENGINE_MISSING", installed: "0.21.0" });
    expect((error as Error).message).toContain(
      "takumi-pdf 0.21.0 is installed; RelKit supports takumi-pdf 0.22.2 only",
    );
  });
});

describe("the page counters", () => {
  test("fail with a coded error before RelKit has loaded the engine", () => {
    expect(() => PageNumber()).toThrow(PdfEngineNotLoadedError);
    expect(() => TotalPages()).toThrow(
      expect.objectContaining({ code: "RELKIT_PDF_ENGINE_NOT_LOADED" }),
    );
  });

  test("render the engine's counters once the engine is loaded", async () => {
    await ensurePdfEngine("0.22.2");
    expect(PageNumber()).toMatchObject({ type: "span", props: { className: "pageNumber" } });
    expect(TotalPages({ format: "lower-roman" })).toMatchObject({
      props: { className: "totalPages lower-roman" },
    });
  });
});
