/** The Notifications pages on the commerce fixture: the list, the preview per language, the test
 * send, a broadcast without one, the deliveries by kind, the outbox and the empty states.
 */
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { playwrightSelection } from "../../scripts/playwright-selection.js";

const { backend } = playwrightSelection("inspector");

test.beforeEach(async ({ page, request }) => {
  await request.post(`${backend}/__fixture__/reset`);
  await page.setViewportSize({ width: 1440, height: 1000 });
});

const setMode = (request: APIRequestContext, mode: string) =>
  request.post(`${backend}/__fixture__/notifications/mode`, { data: { mode } });
const channel = (page: Page, name: "Inbox item" | "Push") => page.getByRole("region", { name });
const deliveries = (page: Page) => page.getByRole("list", { name: "Deliveries" });

async function openShipped(page: Page) {
  await page.goto("/notifications/orders.orderShipped");
  await expect(channel(page, "Inbox item")).toContainText("Order ord_100 is on its way");
}

test("lists the notifications under Runtime, with a broadcast marked", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Notifications", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
  const row = (id: string) => page.getByRole("row").filter({ hasText: id });
  await expect(row("orders.orderShipped")).toContainText("optOut");
  await expect(row("orders.orderShipped")).not.toContainText("broadcast");
  await expect(row("orders.newCollection")).toContainText("broadcast");
  await expect(row("orders.refunded")).toContainText("required");
  await page.getByRole("link", { name: "Open notification" }).first().click();
  await expect(page).toHaveURL(/\/notifications\/orders\.orderShipped$/);
});

test("previews each channel from an example, the form and a language", async ({
  page,
  request,
}) => {
  await openShipped(page);
  // The graph's own answer has no field of this name.
  const body = page.getByLabel(/^body/);
  await expect(body).toHaveValue("DHL brings it today.");
  await expect(channel(page, "Inbox item")).toContainText("DHL brings it today.");
  await expect(channel(page, "Push")).toContainText("order-status");
  await body.fill("Aramex brings it tomorrow.");
  await expect(channel(page, "Push")).toContainText("Aramex brings it tomorrow.");

  await page.getByRole("region", { name: "Preview" }).getByLabel("Language").selectOption("ar");
  await expect(channel(page, "Push")).toContainText("طلبك ord_100 في الطريق");
  await page.getByLabel("Example").selectOption("long");
  await expect(channel(page, "Inbox item")).toContainText("hand-woven Upper Egyptian kilim");
  const { sends } = await (await request.get(`${backend}/__fixture__/notifications/sends`)).json();
  expect(sends).toEqual([]);

  await page.goto("/notifications/orders.refunded");
  await expect(page.getByText(/declares no examples/)).toBeVisible();
  await page.getByLabel(/^orderId/).fill("ord_300");
  await expect(channel(page, "Push")).toContainText("This notification is not pushed.");
});

test("sends a confirmed test and shows its result, delivery and outbox push", async ({
  page,
  request,
}) => {
  await openShipped(page);
  const send = page.getByRole("button", { name: "Send test", exact: true });
  await expect(send).toBeDisabled();
  await page.getByLabel("User ID").fill("user_new");
  await send.click();
  const dialog = page.getByRole("dialog", { name: "Send a test notification?" });
  await expect(dialog).toContainText("user_new gets orders.orderShipped");
  await expect(dialog).toContainText("kept in the local outbox");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Test send canceled; nothing was sent.")).toBeVisible();

  for (const count of [1, 2]) {
    await send.click();
    await dialog.getByRole("button", { name: "Send test" }).click();
    await expect(page.getByTestId("notification-sent")).toContainText(`ntf_test_${count}`);
  }
  await expect(page.getByTestId("notification-sent")).toContainText(
    "Queued for the outbox, for no device; it leaves after 2 minutes",
  );
  const { sends } = await (await request.get(`${backend}/__fixture__/notifications/sends`)).json();
  expect(sends).toMatchObject([
    { userId: "user_new", input: { orderId: "ord_100", carrier: "DHL" }, locale: null },
    { userId: "user_new" },
  ]);
  // Each press is a send of its own, so its key is new.
  expect(sends[0].idempotencyKey).not.toBe(sends[1].idempotencyKey);

  const queued = deliveries(page).getByRole("listitem").first();
  await expect(queued).toContainText("user_new");
  await expect(queued).toContainText("pending");
  await page.getByRole("tab", { name: "Outbox" }).click();
  await expect(page.getByRole("list", { name: "Outbox pushes" })).not.toContainText("user_new");
  await request.post(`${backend}/__fixture__/notifications/worker`);
  const kept = page.getByRole("list", { name: "Outbox pushes" }).getByRole("listitem");
  await expect(kept.filter({ hasText: "user_new" })).toHaveCount(2, { timeout: 10_000 });
  await expect(kept.first()).toContainText("no device");
  await kept.first().locator("summary").click();
  await expect(kept.first()).toContainText("DHL brings it today.");
});

test("a broadcast has a preview and says why it has no test send", async ({ page }) => {
  await page.goto("/notifications/orders.newCollection");
  await expect(channel(page, "Push")).toContainText("The spring collection is here");
  await expect(channel(page, "Inbox item")).toContainText("A broadcast is a push alone");
  await expect(page.getByText(/a test would reach the whole\s+audience/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Send test" })).toHaveCount(0);
  await expect(page.getByLabel("User ID")).toHaveCount(0);
});

test("lists the calls of every kind with their state and reason", async ({ page, request }) => {
  await page.goto("/notifications");
  const row = (text: string | RegExp) =>
    deliveries(page).getByRole("listitem").filter({ hasText: text });
  await expect(row("Join depot-cairo")).toContainText("429 QUOTA_EXCEEDED");
  await expect(row("Join depot-cairo")).toContainText("pending");
  await expect(row("503 UNAVAILABLE")).toContainText("failed");
  await expect(row("group push")).toContainText("group depot-cairo");
  await expect(row("Leave a group")).toContainText("It is in the group again.");
  await expect(row("Forget the user")).toContainText("failed");
  await expect(row("The user turned its push off.")).toContainText("skipped");
  await expect(row("Stop a push")).toContainText("sent");
  await expect(row("A notification that was removed")).toContainText("cancelled");
  const ended = row("broadcast or group");
  await ended.locator("summary").click();
  await expect(ended).toContainText("no longer keeps who it was for");

  await page.goto("/notifications/orders.newCollection");
  await expect(deliveries(page).getByRole("listitem")).toHaveCount(2);

  await setMode(request, "many");
  await page.goto("/notifications");
  await expect(deliveries(page).getByRole("listitem")).toHaveCount(50);
  await page.getByRole("button", { name: "Show up to 200" }).click();
  await expect(deliveries(page).getByRole("listitem")).toHaveCount(120);
});

test("says what is empty, what is missing and what goes to a provider", async ({
  page,
  request,
}) => {
  await setMode(request, "empty");
  await openShipped(page);
  await expect(page.getByText("No recent push of this notification.")).toBeVisible();
  await page.getByRole("tab", { name: "Outbox" }).click();
  await expect(page.getByText("The outbox is empty.")).toBeVisible();

  await setMode(request, "sending");
  await expect(page.getByText(/Pushes go to their provider here/)).toBeVisible({ timeout: 10_000 });

  await setMode(request, "noService");
  await page.goto("/notifications/orders.orderShipped");
  await expect(page.getByRole("alert").filter({ hasText: "could not be read" })).toContainText(
    "no notifications service",
  );

  await setMode(request, "none");
  await page.goto("/notifications");
  await expect(page.getByText("This application declares no notifications.")).toBeVisible();
  await expect(page.getByText(/relkit add notification/)).toBeVisible();
  await expect(page.getByText(/no notifications service/)).toBeVisible();
  await page.goto("/notifications/orders.gone");
  await expect(page.getByText("The graph has no notification orders.gone.")).toBeVisible();
});

test("keeps the last list and says so when a read fails", async ({ page }) => {
  await openShipped(page);
  await expect(deliveries(page).getByRole("listitem").first()).toBeVisible();
  await page.route("**/runtime/notifications/deliveries**", (route) => route.abort());
  await expect(page.getByText(/The deliveries could not be read/)).toBeVisible({ timeout: 10_000 });
  await expect(deliveries(page).getByRole("listitem").first()).toBeVisible();
});

test("sends a test by keyboard alone and returns to the button", async ({ page }) => {
  await openShipped(page);
  await page.getByLabel("User ID").focus();
  await page.keyboard.type("user_quiet");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const send = page.getByRole("button", { name: "Send test", exact: true });
  await expect(send).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Send a test notification?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("notification-sent")).toContainText("push turned off");
  await expect(send).toBeFocused();

  const first = deliveries(page).locator("summary").first();
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(deliveries(page).getByText("Delivery ID").first()).toBeVisible();
});

test("fits a phone with a long title, and many deliveries", async ({ page, request }) => {
  await setMode(request, "many");
  await page.setViewportSize({ width: 390, height: 844 });
  await openShipped(page);
  await page.getByLabel("Example").selectOption("long");
  await expect(channel(page, "Push")).toContainText("hand-woven Upper Egyptian kilim");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(390);
});
