/**
 * `defineNotificationsService`: the options it takes and refuses, and the built-in export behind it,
 * whose contract names exactly the members it carries.
 */
import { describe, expect, test } from "vitest";
import { defineNotificationsService } from "../../src/app/notifications.js";
import { liveExport, quietExport } from "../../src/notifications/service/export.js";
import {
  exportContractOf,
  exportMembersOf,
  importStateOf,
  importedListsOf,
  importedMembersOf,
} from "../../src/services/index.js";

/** Mounts the service with options TypeScript would refuse. */
const define = (options: unknown) => () => defineNotificationsService(options as never);
const propsOf = (options?: object) =>
  importStateOf(defineNotificationsService(options as never))?.props;

describe("the options", () => {
  test("none is required, and each has its default", () => {
    expect(propsOf()).toEqual({
      inbox: { live: true, retention: "90 days" },
      devices: { staleAfter: "270 days" },
      defaultLocale: "en",
      locales: ["en"],
    });
  });

  test("the languages are the default one alone, or a list that holds it", () => {
    expect(propsOf({ defaultLocale: "ar" })).toMatchObject({ locales: ["ar"] });
    expect(propsOf({ locales: ["en", "ar"] })).toMatchObject({ defaultLocale: "en" });
    expect(define({ locales: ["ar"] })).toThrow(
      "defineNotificationsService options: Expected locales to include defaultLocale.",
    );
  });

  test.each([
    [{ live: true }, '"live" is not a defineNotificationsService option.'],
    [{ inbox: { sound: true } }, '"inbox.sound" is not a defineNotificationsService option.'],
    [{ inbox: { live: "no" } }, "defineNotificationsService inbox.live: Expected boolean."],
    [{ inbox: "90 days" }, "defineNotificationsService inbox must be an object."],
    [
      { inbox: { retention: "3 months" } },
      'defineNotificationsService inbox.retention: Expected a duration, such as "90 days".',
    ],
    [
      { devices: { staleAfter: "0 days" } },
      'defineNotificationsService devices.staleAfter: Expected a duration, such as "90 days".',
    ],
    [{ userId: "id" }, "defineNotificationsService userId must be a function of the session."],
    [null, "defineNotificationsService options must be an object."],
  ])("%j is refused", (options, message) => {
    expect(define(options)).toThrow(new TypeError(message));
  });
});

describe("the built-in export", () => {
  test.each([
    ["with the live channel", liveExport, ["channel", "error", "function"]],
    ["without it", quietExport, ["error", "function"]],
  ])("its contract names every member and entity it carries, %s", (_, exported, kinds) => {
    const contract = exportContractOf(exported);
    const members = exportMembersOf(exported) ?? [];
    const named = (kind: string) =>
      members.filter((member) => member.kind === kind).map((member) => member.name);

    for (const kind of kinds)
      expect(contract?.members[kind]?.map(({ name }) => name)).toEqual(named(kind).sort());
    expect(contract?.entities.map(({ key }) => `notifications.${key}`)).toEqual(named("entity"));
    expect(Object.keys(contract?.members ?? {})).toEqual(kinds);
    expect(contract?.props).toMatchObject({ type: "object" });
  });

  test("the function that takes its users from the input is private", () => {
    const service = defineNotificationsService();
    const functions = exportContractOf(liveExport)?.members["function"];
    expect(functions).toContainEqual({ name: "notifications.accept", exposure: "internal" });
    expect(importedMembersOf(service, "alerts").map(({ name }) => name)).toContain("alerts.accept");
    expect(importedListsOf(service, "alerts").functions).toContain("alerts.listInbox");
    expect(importedListsOf(service, "alerts").functions).not.toContain("alerts.accept");
  });

  test("without the live channel no function lists one", () => {
    const listed = (live: boolean) =>
      importedMembersOf(defineNotificationsService({ inbox: { live } }), "alerts").flatMap(
        ({ descriptor }) =>
          (descriptor as { readonly dependencies?: { readonly channels?: readonly string[] } })
            .dependencies?.channels ?? [],
      );
    expect(new Set(listed(true))).toEqual(new Set(["alerts.inbox"]));
    expect(listed(false)).toEqual([]);
  });

  test("the folder names its members, and two mounts share none", () => {
    const alerts = importedMembersOf(defineNotificationsService(), "alerts");
    const notices = importedMembersOf(defineNotificationsService(), "notices");
    expect(alerts.map(({ name }) => name)).toContain("alerts.listInbox");
    expect(notices.map(({ name }) => name)).toContain("notices.listInbox");
    expect(alerts[0]?.descriptor).not.toBe(notices[0]?.descriptor);
  });
});
