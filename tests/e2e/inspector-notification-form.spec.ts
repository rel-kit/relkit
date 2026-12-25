/** The form and the test send of the notification page: what a box cannot say by itself, a refused
 * input, an answer that was lost, and going from one notification to another.
 */
import { expect, test, type Page } from "@playwright/test";
import { playwrightSelection } from "../../scripts/playwright-selection.js";

const { backend } = playwrightSelection("inspector");

test.beforeEach(async ({ page, request }) => {
  await request.post(`${backend}/__fixture__/reset`);
  await page.setViewportSize({ width: 1440, height: 1000 });
});

const channel = (page: Page, name: "Inbox item" | "Push") => page.getByRole("region", { name });

async function openShipped(page: Page) {
  await page.goto("/notifications/orders.orderShipped");
  await expect(channel(page, "Inbox item")).toContainText("Order ord_100 is on its way");
}

test("shows an invalid input at its field, found by the form or the application", async ({
  page,
}) => {
  await openShipped(page);
  const order = page.getByLabel(/^orderId/);
  await order.fill("");
  await expect(page.locator("#schema-field-orderId-error")).toHaveText("orderId is required.");
  await expect(order).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("User ID").fill("user_1");
  await page.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(/Fix the input first/)).toBeVisible();

  await order.fill("ab");
  await expect(page.locator("#schema-field-orderId-error")).toHaveText(
    "orderId was refused: too small or too short.",
  );
  await order.fill("ord_5");
  await expect(page.locator("#schema-field-orderId-error")).toHaveCount(0);
  await expect(channel(page, "Push")).toContainText("Order ord_5 is on its way");
});

test("sends null and the empty text, and tells them from nothing", async ({ page }) => {
  await openShipped(page);
  const previews: Record<string, unknown>[] = [];
  page.on("request", (sent) => {
    if (sent.url().endsWith("orders.orderShipped/preview"))
      previews.push((sent.postDataJSON() as { input: Record<string, unknown> }).input);
  });
  const note = page.getByRole("textbox", { name: /^note/ });
  const isNull = page.getByRole("checkbox", { name: "Send note as null" });
  await expect(isNull).toBeChecked();
  await expect(note).toHaveAttribute("placeholder", "null");
  await note.fill("12345");
  await expect(isNull).not.toBeChecked();
  await expect.poll(() => previews.at(-1)).toMatchObject({ note: "12345" });
  await note.fill("");
  await expect.poll(() => previews.at(-1)).not.toHaveProperty("note");
  await page.getByRole("checkbox", { name: "Send note as empty text" }).focus();
  await page.keyboard.press("Space");
  await expect.poll(() => previews.at(-1)).toMatchObject({ note: "" });
  await isNull.check();
  await expect.poll(() => previews.at(-1)).toMatchObject({ note: null });

  await page.getByLabel(/^body/).fill("");
  await expect(page.locator("#schema-field-body-error")).toHaveText("body is required.");
  await page.getByRole("checkbox", { name: "Send body as empty text" }).check();
  await expect(page.locator("#schema-field-body-error")).toHaveCount(0);
  await expect.poll(() => previews.at(-1)).toMatchObject({ body: "" });
});

test("keeps JSON and text apart in a field that takes both", async ({ page }) => {
  await openShipped(page);
  const previews: Record<string, unknown>[] = [];
  page.on("request", (sent) => {
    if (sent.url().endsWith("orders.orderShipped/preview"))
      previews.push((sent.postDataJSON() as { input: Record<string, unknown> }).input);
  });
  const pickup = page.getByRole("textbox", { name: /^pickup/ });
  const isJson = page.getByRole("checkbox", { name: "Send pickup as JSON" });
  await expect(pickup).toHaveValue('{"gate":4}');
  await expect(isJson).toBeChecked();
  await pickup.fill('{"gate":5}');
  await expect.poll(() => previews.at(-1)).toMatchObject({ pickup: { gate: 5 } });

  await pickup.fill('{"gate":');
  const error = page.locator("#schema-field-pickup-error");
  await expect(error).toHaveText("pickup is not valid JSON.");
  await expect(pickup).toHaveAttribute("aria-invalid", "true");
  await isJson.focus();
  await page.keyboard.press("Space");
  await expect(error).toHaveCount(0);
  await expect(pickup).toHaveValue('{"gate":');
  await expect.poll(() => previews.at(-1)).toMatchObject({ pickup: '{"gate":' });
  await pickup.fill("42");
  await expect.poll(() => previews.at(-1)).toMatchObject({ pickup: "42" });
  await expect(page.getByRole("checkbox", { name: "Send note as JSON" })).toHaveCount(0);
});

test("a send that ran out of time says the test may have been sent", async ({ page }) => {
  await openShipped(page);
  await page.route("**/orders.orderShipped/send", (route) =>
    route.fulfill({
      status: 409,
      json: {
        protocol: "relkit.inspector",
        version: 1,
        generationId: "commerce-generation-1",
        graphHash: "sha256:commerce-inspector-fixture-v1",
        action: "notification.send",
        error: "RELKIT_INSPECTOR_ACTION_FAILED",
        cause: { status: 504, code: "timeout" },
      },
    }),
  );
  await page.getByLabel("User ID").fill("user_1");
  await page.getByRole("button", { name: "Send test", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(/ran out of time, so the test may have been sent/)).toBeVisible();
  await expect(page.getByText(/was refused/)).toHaveCount(0);
});

test("a lost answer says the test may have been sent, and does not send it twice", async ({
  page,
  request,
}) => {
  await openShipped(page);
  let count = 0;
  await page.route("**/orders.orderShipped/send", async (route) => {
    count += 1;
    if (count > 1) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.getByLabel("User ID").fill("user_1");
  const dialog = page.getByRole("dialog", { name: "Send a test notification?" });
  const send = async () => {
    await page.getByRole("button", { name: "Send test", exact: true }).click();
    await dialog.getByRole("button", { name: "Send test" }).click();
  };
  await send();
  await expect(page.getByText(/the test may have been sent/)).toBeVisible();
  await expect(page.getByText(/was refused/)).toHaveCount(0);
  await send();
  await expect(page.getByTestId("notification-sent")).toContainText("ntf_test_1");
  const { sends } = await (await request.get(`${backend}/__fixture__/notifications/sends`)).json();
  expect(sends).toHaveLength(1);
});

test("a failure of the application goes once the form finds the input invalid", async ({
  page,
}) => {
  await openShipped(page);
  const order = page.getByLabel(/^orderId/);
  await order.fill("ab");
  await expect(page.getByText(/The notification was not written/)).toBeVisible();
  await order.fill("");
  await expect(page.locator("#schema-field-orderId-error")).toHaveText("orderId is required.");
  await expect(page.getByText(/The notification was not written/)).toHaveCount(0);
});

test("another notification starts without the first one's input, preview and result", async ({
  page,
}) => {
  await openShipped(page);
  await page.getByLabel(/^orderId/).fill("ord_first");
  await expect(channel(page, "Push")).toContainText("Order ord_first is on its way");
  const preview = page.getByRole("region", { name: "Preview" });
  await preview.getByLabel("Language").selectOption("ar");
  await page.getByLabel("User ID").fill("user_1");
  await page.getByRole("button", { name: "Send test", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send test" }).click();
  await expect(page.getByTestId("notification-sent")).toBeVisible();

  // By the router, so the application stays loaded and only the ID in the address changes.
  await page.evaluate(() => {
    const { next } = window as unknown as { next: { router: { push: (href: string) => void } } };
    next.router.push("/notifications/orders.refunded");
  });
  await expect(page.getByRole("heading", { name: "orders.refunded", level: 1 })).toBeVisible();
  await expect(page.getByLabel(/^orderId/)).toHaveValue("");
  await expect(page.getByLabel("User ID")).toHaveValue("");
  await expect(preview.getByLabel("Language")).toHaveValue("en");
  await expect(page.getByTestId("notification-sent")).toHaveCount(0);
  await expect(page.getByText(/Test sent/)).toHaveCount(0);
  await expect(channel(page, "Inbox item")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("ord_first");
});
