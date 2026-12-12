/** A render uses font files only and draws images from project files or data: URLs. */
import { describe, expect, test } from "vitest";
import { createPdfClient } from "../../src/pdfs/client.ts";
import {
  PdfCharacterUncoveredError,
  PdfFontMissingError,
  PdfImageUnavailableError,
} from "../../src/pdfs/runtime-errors.ts";
import { binding, embeddedFonts, invoice, readPdf } from "./fixtures/pdfs.ts";
import { page } from "./fixtures/templates.tsx";

const DISPLAY = "fonts/InterDisplay-Regular.woff2";
const DOT =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const input = { orderId: "a", lines: [] };

function render(body: () => unknown, fonts: readonly string[] = []) {
  return createPdfClient(invoice, binding(page(body) as never, fonts)).render(input);
}

describe("fonts", () => {
  test("text without a family is set in Inter, never in the engine's built-in font", async () => {
    const pdf = await render(() => (
      <main>
        <p>Regular</p>
        <p tw="font-bold">Bold</p>
        <p tw="font-mono">Mono</p>
        <p style={{ fontFamily: "serif" }}>Serif</p>
      </main>
    ));
    expect(embeddedFonts(pdf.bytes)).toEqual(["Inter-Bold", "Inter-Regular"]);
  });

  test("a family of a file under fonts/ is used when a template names it with CSS", async () => {
    const pdf = await render(
      () => (
        <main>
          <p style={{ fontFamily: "'Inter Display', sans-serif" }}>Style</p>
          <p tw="font-[Inter_Display]">Class</p>
        </main>
      ),
      [DISPLAY],
    );
    expect(embeddedFonts(pdf.bytes)).toEqual(["InterDisplay-Regular"]);
    expect((await readPdf(pdf.bytes))[0]!.text).toBe("StyleClass");
  });

  test("a family no file provides fails with a coded error naming it", async () => {
    const error = await render(() => <p style={{ fontFamily: "Roboto" }}>Hi</p>).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(PdfFontMissingError);
    expect(error).toMatchObject({ code: "RELKIT_PDF_FONT_MISSING", family: "Roboto" });
    expect((error as Error).message).toContain('names the font family "Roboto"');
    expect((error as Error).message).toContain("The families are: Inter.");
  });

  test("a character no font draws fails with a coded error naming it", async () => {
    const error = await render(() => <p>日本</p>).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(PdfCharacterUncoveredError);
    expect(error).toMatchObject({ code: "RELKIT_PDF_CHARACTER_UNCOVERED" });
    expect((error as Error).message).toContain("日 (U+65E5)");
  });
});

describe("images", () => {
  test("a path under src/templates/pdfs and a data: URL are drawn", async () => {
    const pdf = await render(() => (
      <main>
        <img src="images/dot.png" width={20} height={20} />
        <img src={DOT} width={20} height={20} />
      </main>
    ));
    const text = Buffer.from(pdf.bytes).toString("latin1");
    expect(text.match(/\/Subtype\s*\/Image/g)?.length ?? 0).toBeGreaterThanOrEqual(1);
  });

  test.each([
    ["https://example.com/logo.png", "remote", "is a remote address"],
    ["//example.com/logo.png", "remote", "is a remote address"],
    ["../secret.png", "outside", "is outside src/templates/pdfs/"],
    ["/etc/logo.png", "outside", "is outside src/templates/pdfs/"],
    ["images/missing.png", "missing", "is not a file under src/templates/pdfs/"],
  ])("%s fails with a coded error naming it", async (src, reason, words) => {
    const error = await render(() => <img src={src} width={20} height={20} />).catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(PdfImageUnavailableError);
    expect(error).toMatchObject({ code: "RELKIT_PDF_IMAGE_UNAVAILABLE", src, reason });
    expect((error as Error).message).toContain(`"${src}", which ${words}`);
  });
});
