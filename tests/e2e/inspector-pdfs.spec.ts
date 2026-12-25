/** The PDFs pages on the commerce fixture: the blob viewer, page sizes, the theme field, the
 * preview limit, Download and the dev reload.
 */
import { expect, test, type APIRequestContext } from "@playwright/test";
import { playwrightSelection } from "../../scripts/playwright-selection.js";

const { backend } = playwrightSelection("inspector");

test.beforeEach(async ({ page, request }) => {
  await request.post(`${backend}/__fixture__/reset`);
  await page.setViewportSize({ width: 1440, height: 1000 });
});

interface Render {
  readonly pdfId: string;
  readonly input: Record<string, unknown>;
  readonly size: string | null;
}

async function renders(request: APIRequestContext): Promise<readonly Render[]> {
  return (
    (await (await request.get(`${backend}/__fixture__/pdfs/renders`)).json()) as {
      renders: Render[];
    }
  ).renders;
}

test("shows the rendered PDF with its pages, size, page presets and source links", async ({
  page,
  request,
}) => {
  await page.goto("/pdfs/orders.invoice");
  const viewer = page.locator('object[aria-label="Preview of orders.invoice"]');
  await expect(viewer).toHaveAttribute("type", "application/pdf");
  await expect(viewer).toHaveAttribute("data", /^blob:.*#view=FitH$/);
  await expect(page.getByTestId("pdf-pages")).toHaveText("2");
  await expect(page.getByTestId("pdf-size")).toHaveText(/\d+(\.\d)? (B|KB)/);
  await expect(page.getByText("The content does not reflow", { exact: false })).toBeVisible();
  await expect(page.getByRole("radio", { name: "A4" })).toBeChecked();
  expect((await renders(request)).at(-1)).toMatchObject({ size: null });

  await page.getByRole("group", { name: "Page size" }).getByText("Letter").click();
  await expect(page.getByRole("note").filter({ hasText: "Preview at Letter" })).toContainText(
    "the application produces A4",
  );
  await expect.poll(async () => (await renders(request)).at(-1)?.size).toBe("letter");

  await page.getByLabel("Fit to width").uncheck();
  await expect(viewer).toHaveAttribute("data", /^blob:[^#]*$/);

  const links = page.locator('a[href^="vscode://file/"]');
  await expect(links.filter({ hasText: "invoice.pdf.ts" })).toHaveCount(1);
  await expect(links.filter({ hasText: "src/templates/pdfs/invoice.tsx" })).toHaveCount(1);
});

test("sets the theme field and renders again when the schema has one", async ({
  page,
  request,
}) => {
  await page.goto("/pdfs/orders.invoice");
  await expect(page.getByTestId("pdf-pages")).toHaveText("2");
  await page.getByRole("group", { name: "Theme" }).getByText("Dark").click();
  await expect
    .poll(async () => (await renders(request)).at(-1)?.input)
    .toEqual({ orderId: "ord_100", theme: "dark", note: null });
  await expect(page.getByText("Theme sets the input's theme field")).toBeVisible();
});

test("changes only the viewer when the schema has no theme field", async ({ page, request }) => {
  await page.goto("/pdfs/orders.catalog");
  await expect(page.getByText(/over the preview limit/)).toBeVisible();
  const before = (await renders(request)).length;
  await page.getByRole("group", { name: "Theme" }).getByText("Dark").click();
  await expect(page.locator("[data-viewer-theme]")).toHaveAttribute("data-viewer-theme", "dark");
  await expect(page.getByText(/has no theme field/)).toBeVisible();
  await page.waitForTimeout(500);
  expect((await renders(request)).length).toBe(before);
});

test("offers Download above the preview limit, under the descriptor's file name", async ({
  page,
}) => {
  await page.goto("/pdfs/orders.catalog");
  await expect(page.getByText(/catalog\.pdf|over the preview limit/).first()).toBeVisible();
  await expect(page.locator("object")).toHaveCount(0);
  await expect(page.getByTestId("pdf-pages")).toHaveText("3");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download catalog.pdf" }).click();
  expect((await download).suggestedFilename()).toBe("catalog.pdf");
});

test("downloads the rendered PDF under its file name", async ({ page }) => {
  await page.goto("/pdfs/orders.invoice");
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download invoice-ord_100.pdf" }).click();
  expect((await download).suggestedFilename()).toBe("invoice-ord_100.pdf");
});

test("renders the open PDF again after a template is saved", async ({ page, request }) => {
  await page.goto("/pdfs/orders.invoice");
  await expect(page.getByTestId("pdf-pages")).toHaveText("2");
  const before = (await renders(request)).length;
  await request.post(`${backend}/__fixture__/templates/save`);
  await expect
    .poll(async () => (await renders(request)).length, { timeout: 10_000 })
    .toBeGreaterThan(before);
});

test("names the presets, theme and fit controls in keyboard order", async ({ page }) => {
  await page.goto("/pdfs/orders.invoice");
  const a4 = page.getByRole("radio", { name: "A4" });
  await a4.focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "Light" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Fit to width" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Download invoice-ord_100.pdf" })).toBeFocused();
});
