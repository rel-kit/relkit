/** The `--provider` values of `relkit add notification` come from one table: a third row is everywhere. */
import { expect, test } from "bun:test";
import { resolve } from "node:path";
import { notificationCommand } from "../src/cli-help-add-notification.js";
import { findCliHelp } from "../src/cli-help-model.js";
import { resolveAddRequest, type PromptDriver } from "../src/scaffolding/index.js";
import {
  PUSH_PROVIDERS,
  pushProviderChoices,
  pushProviderRow,
  pushProviderValues,
  unknownPushProviderMessage,
  type PushProviderRow,
} from "../src/scaffolding/push-providers.js";

const herald = {
  value: "herald",
  package: "@relkit/fcm",
  factory: "herald",
  variables: ["HERALD_KEY"],
  identity: false,
} as const satisfies PushProviderRow;
const table = [...PUSH_PROVIDERS, herald];

/** Answers the adapter question and records every message the command asks. */
function answering(provider: string, asked: string[]): PromptDriver {
  return {
    text: async (options) => options.initialValue ?? "value",
    select: async (options) => {
      asked.push(options.message);
      return (
        options.message.includes("push adapter")
          ? provider
          : (options.initialValue ?? options.options[0]?.value)
      ) as never;
    },
    multiselect: async () => [],
    confirm: async () => true,
    note: () => undefined,
    intro: () => undefined,
    outro: () => undefined,
  };
}

test("the help, the prompt and the error list read the table", () => {
  const option = findCliHelp(["add", "notification"])?.options.find(
    ({ name }) => name === "provider",
  );
  expect(option?.description).toContain("fcm, onesignal");
  expect(
    pushProviderChoices()
      .map(({ value }) => value)
      .slice(1),
  ).toEqual(["fcm", "onesignal"]);
});

test("a third row appears in the help, the prompt and the error list", () => {
  const help = notificationCommand([], pushProviderValues(table));
  expect(help.options.find(({ name }) => name === "provider")?.description).toContain(
    "fcm, onesignal, herald",
  );
  expect(pushProviderChoices(table).map(({ value }) => value)).toContain("herald");
  expect(unknownPushProviderMessage("novu", table)).toContain("fcm, onesignal, herald");
  expect(pushProviderRow("herald", table)).toBe(herald);
  expect(pushProviderRow("herald")).toBeUndefined();
});

test("an interactive run asks for the adapter, and none keeps the inbox alone", async () => {
  const args = ["notification", "Order Shipped", "--service", "hello"];
  const cwd = resolve(import.meta.dir, "../../../templates/default/v1/minimal");
  const asked: string[] = [];
  const run = (provider: string) =>
    resolveAddRequest(args, { cwd, interactive: true, promptDriver: answering(provider, asked) });

  expect(await run("onesignal")).toMatchObject({ kind: "notification", provider: "onesignal" });
  expect(await run("__none__")).not.toHaveProperty("provider");
  expect(asked).toEqual([
    "Which push adapter also sends it to devices?",
    "Which push adapter also sends it to devices?",
  ]);
});
