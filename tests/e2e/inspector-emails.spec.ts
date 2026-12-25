/** The Emails pages on the commerce fixture: navigation, the sandboxed preview, its widths and
 * themes, Send test through a stubbed entry or the outbox, the Outbox tab and the dev reload.
 */
import { expect, test, type Page } from "@playwright/test";
import { playwrightSelection } from "../../scripts/playwright-selection.js";

const { backend } = playwrightSelection("inspector");

test.beforeEach(async ({ page, request }) => {
  await request.post(`${backend}/__fixture__/reset`);
  await page.setViewportSize({ width: 1440, height: 1000 });
});

const frame = (page: Page) => page.frameLocator('iframe[title="Preview of orders.receipt"]');

async function openReceipt(page: Page) {
  await page.goto("/emails/orders.receipt");
  await expect(page.getByTestId("email-subject")).toHaveText("Receipt for ord_100");
}

test("lists emails and PDFs under Runtime and opens their detail routes", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Emails", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Emails", level: 1 })).toBeVisible();
  await expect(page.getByText("orders.shipped")).toBeVisible();
  await page.getByRole("link", { name: "Open email" }).first().click();
  await expect(page).toHaveURL(/\/emails\/orders\.receipt$/);
  await page.getByRole("link", { name: "PDFs", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "PDFs", level: 1 })).toBeVisible();
  await page.getByRole("link", { name: "Open PDF" }).first().click();
  await expect(page).toHaveURL(/\/pdfs\/orders\.invoice$/);
});

test("renders the first example in a sandboxed frame where scripts do not run", async ({
  page,
}) => {
  const console: string[] = [];
  page.on("console", (message) => console.push(message.text()));
  await openReceipt(page);
  await expect(page.getByLabel("Example")).toHaveValue("paid");
  await expect(page.locator('iframe[title="Preview of orders.receipt"]')).toHaveAttribute(
    "sandbox",
    "",
  );
  await expect(frame(page).getByRole("heading", { name: "Receipt for ord_100" })).toBeVisible();
  await expect(frame(page).locator("body")).not.toHaveAttribute("data-ran", "yes");
  expect(console).not.toContain("email-script-ran");
  await expect(page.getByText("Shop <shop@example.com>")).toBeVisible();

  await page.getByLabel("Example").selectOption("refunded");
  await expect(page.getByTestId("email-subject")).toHaveText("Receipt for ord_200");
  await page.locator("#schema-field-orderId").fill("ord_custom");
  await expect(page.getByTestId("email-subject")).toHaveText("Receipt for ord_custom");

  await page.getByRole("tab", { name: "Plain text" }).click();
  await expect(page.getByText("Receipt for ord_custom", { exact: true }).last()).toBeVisible();
  await page.getByRole("tab", { name: "Source" }).click();
  await expect(page.getByText(/<h1>Receipt for ord_custom<\/h1>/)).toBeVisible();

  const links = page.locator('a[href^="vscode://file/"]');
  await expect(links.filter({ hasText: "order-receipt.email.ts" })).toHaveCount(1);
  await expect(links.filter({ hasText: "src/templates/emails/order-receipt.tsx" })).toHaveCount(1);
  expect(console).not.toContain("email-script-ran");

  await page.goto("/emails/orders.shipped");
  await expect(page.getByText(/declares no examples/)).toBeVisible();
});

test("sets the frame width with the presets and the handle, in both themes", async ({ page }) => {
  await openReceipt(page);
  const iframe = page.locator('iframe[title="Preview of orders.receipt"]');
  const width = async () => Math.round((await iframe.boundingBox())!.width);
  for (const theme of ["Light", "Dark"] as const) {
    await page.getByRole("group", { name: "Preview theme" }).getByText(theme).click();
    for (const [label, expected] of [
      ["375px", 375],
      ["600px", 600],
    ] as const) {
      await page.getByRole("group", { name: "Preview width" }).getByText(label).click();
      expect(await width()).toBe(expected);
    }
    await page.getByRole("group", { name: "Preview width" }).getByText("Full").click();
    const pane = (await page.locator(".email-frame-pane").boundingBox())!.width;
    expect(await width()).toBeGreaterThan(Math.min(pane - 40, 640));
    await expect(iframe).toHaveCSS("color-scheme", theme.toLowerCase());
    const background = await frame(page)
      .locator("body")
      .evaluate((body) => getComputedStyle(body).backgroundColor);
    expect(background).toBe(theme === "Dark" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)");
  }
  await expect(page.getByText(/Gmail and Outlook ignore those styles/)).toBeVisible();
  await page.getByLabel("Emulate colour inversion").check();
  await expect(iframe).toHaveCSS("filter", /invert\(1\)/);

  await page.getByRole("group", { name: "Preview width" }).getByText("600px").click();
  const handle = page.getByRole("separator", { name: "Resize the preview width" });
  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", "590");
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 150, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await width()).toBeLessThan(460);
});

test("sends a test to the outbox when the entry's variable is missing", async ({
  page,
  request,
}) => {
  await openReceipt(page);
  await page.getByLabel("Recipient").fill("dev@example.com");
  await page.getByRole("button", { name: "Send test" }).click();
  const dialog = page.getByRole("dialog", { name: "Send a test email?" });
  await expect(dialog).toContainText("stored in the local outbox");
  await expect(dialog).toContainText("RESEND_API_KEY is not set");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Test send canceled; nothing was sent.")).toBeVisible();

  await page.getByRole("button", { name: "Send test" }).click();
  await dialog.getByRole("button", { name: "Store in outbox" }).click();
  await expect(page.getByText(/Stored in the local outbox/)).toBeVisible();
  const sends = await (await request.get(`${backend}/__fixture__/emails/entry-sends`)).json();
  expect(sends.sends).toHaveLength(0);

  await page.getByRole("tab", { name: "Outbox" }).click();
  const outbox = page.getByRole("list", { name: "Outbox emails" });
  await expect(outbox.getByRole("listitem")).toHaveCount(4);
  const test = outbox.getByRole("listitem").filter({ hasText: "dev@example.com" });
  await expect(test).toContainText("test");
  await test.locator("summary").click();
  await expect(test.locator("iframe")).toHaveAttribute("sandbox", "");
});

test("sends a confirmed test through the stubbed entry and keeps its copy", async ({
  page,
  request,
}) => {
  await request.post(`${backend}/__fixture__/emails/entry`, { data: { set: true } });
  await openReceipt(page);
  await page.getByLabel("Recipient").fill("dev@example.com");
  await page.getByRole("button", { name: "Send test" }).click();
  const dialog = page.getByRole("dialog", { name: "Send a test email?" });
  await expect(dialog).toContainText("through the resend entry");
  await dialog.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(/Sent through the resend entry/)).toBeVisible();
  const sends = await (await request.get(`${backend}/__fixture__/emails/entry-sends`)).json();
  expect(sends.sends).toEqual([
    {
      emailId: "orders.receipt",
      to: "dev@example.com",
      input: { orderId: "ord_100", total: 12, note: null },
    },
  ]);

  await page.getByRole("tab", { name: "Outbox" }).click();
  const items = page.getByRole("list", { name: "Outbox emails" }).getByRole("listitem");
  const copy = items.filter({ hasText: "dev@example.com" });
  await expect(copy).toContainText("entry: resend");
  await expect(copy).toContainText("test");
  // A handler's send under relkit dev through the entry, a scheduled one and a canceled one.
  const handler = items.filter({ hasText: "Receipt for ord_9" });
  await expect(handler).toContainText("entry: resend");
  await expect(handler).toContainText("sent");
  const scheduled = items.filter({ hasText: /Receipt for ord_10(?!\d)/ });
  await expect(scheduled).toContainText("scheduled");
  await scheduled.locator("summary").click();
  await expect(scheduled).toContainText("Scheduled for");
  await expect(items.filter({ hasText: "Receipt for ord_11" })).toContainText("canceled");
});

test("shows the reason of a refused send", async ({ page }) => {
  await openReceipt(page);
  await page.getByLabel("Recipient").fill("not-an-address");
  await page.getByRole("button", { name: "Send test" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Store in outbox" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "The test send was refused" }),
  ).toContainText(/request|invalid/i);
});

test("a lost answer says the test may have been sent, and keeps its key", async ({ page }) => {
  await openReceipt(page);
  const keys: string[] = [];
  await page.route("**/actions/emails/orders.receipt/send", async (route) => {
    keys.push((route.request().postDataJSON() as { idempotencyKey: string }).idempotencyKey);
    if (keys.length > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.getByLabel("Recipient").fill("dev@example.com");
  const dialog = page.getByRole("dialog", { name: "Send a test email?" });
  const send = async () => {
    await page.getByRole("button", { name: "Send test" }).click();
    await dialog.getByRole("button", { name: "Store in outbox" }).click();
  };
  await send();
  await expect(page.getByText(/the test may have been sent/)).toBeVisible();
  await expect(page.getByText(/was refused/)).toHaveCount(0);
  await send();
  await expect(page.getByText(/Stored in the local outbox/)).toBeVisible();
  expect(keys[1]).toBe(keys[0]);
  await page.getByRole("tab", { name: "Outbox" }).click();
  const outbox = page.getByRole("list", { name: "Outbox emails" }).getByRole("listitem");
  await expect(outbox.filter({ hasText: "dev@example.com" })).toHaveCount(1);
});

test("renders the open preview again after a template is saved", async ({ page, request }) => {
  await openReceipt(page);
  await expect(frame(page).getByText("Template version 1")).toBeVisible();
  await request.post(`${backend}/__fixture__/templates/save`);
  await expect(frame(page).getByText("Template version 2")).toBeVisible({ timeout: 10_000 });
});

test("names the toggle, presets and tabs and keeps them in keyboard order", async ({ page }) => {
  await openReceipt(page);
  await expect(page.getByRole("tab", { name: "HTML" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Outbox" })).toBeVisible();
  const light = page.getByRole("radio", { name: "Light" });
  await light.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Dark" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "600px" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "375px" })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Emulate colour inversion" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("separator", { name: "Resize the preview width" })).toBeFocused();
});
