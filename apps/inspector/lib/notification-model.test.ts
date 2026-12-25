import { describe, expect, test } from "bun:test";
import { InspectorApiError } from "./api-types";
import {
  inputProblems,
  knownLocale,
  notificationFailure,
  notificationFields,
  pushDestinationText,
  pushTimingText,
  sendDescription,
  sentTexts,
} from "./notification-model";
import type { InspectorNotificationPush } from "./notification.types";

const push: InspectorNotificationPush = {
  destination: "entry",
  entry: "default",
  adapter: "fcm",
  after: "2 minutes",
  unless: "seen",
  ttl: "1 day",
};
const outbox = { ...push, destination: "outbox" } as const;

function refused(code: string, cause?: object): InspectorApiError {
  return new InspectorApiError(code, code, 409, "http", cause === undefined ? {} : { cause });
}

describe("notification model", () => {
  test("reads a node, with optOut when it names no preference", () => {
    const node = {
      id: "orders.shipped",
      domainId: "orders",
      channels: ["inbox"],
      urgency: "active",
    };
    expect(notificationFields(node)).toMatchObject({ preference: "optOut", broadcast: false });
    expect(notificationFields({ ...node, preference: "optIn" }).preference).toBe("optIn");
  });

  test("says where a push goes and when it leaves", () => {
    expect(pushDestinationText(push)).toBe("Through the entry default (fcm)");
    expect(pushDestinationText(outbox)).toBe("To the local outbox, not the entry default (fcm)");
    const none = { ...outbox, entry: null, adapter: null };
    expect(pushDestinationText(none)).toBe("To the local outbox; there is no push entry");
    expect(pushDestinationText({ ...none, destination: "none" })).toContain("Nowhere");
    expect(pushTimingText(push)).toBe("After 2 minutes, unless the inbox item was seen");
    expect(pushTimingText({ ...push, after: null, unless: null })).toBe("At once");
  });

  test("the confirmation names the user and what each channel does", () => {
    const notification = { id: "orders.shipped", channels: ["inbox", "push"] } as const;
    const local = sendDescription({ ...notification, push: outbox }, "user_1");
    expect(local).toContain("user_1 gets orders.shipped");
    expect(local).toContain("no device gets it");
    const real = sendDescription({ ...notification, push }, "user_1");
    expect(real).toContain("goes to their devices through the entry default (fcm)");
    const inbox = sendDescription({ id: "a.b", channels: ["inbox"], push: null }, "user_1");
    expect(inbox).not.toContain("push");
  });

  test("a sent test says what became of each channel it uses", () => {
    const both = { channels: ["inbox", "push"], push } as const;
    expect(sentTexts({ inbox: "stored", push: "queued" }, both)).toEqual({
      inbox: "Stored",
      push: "Queued; it leaves after 2 minutes",
    });
    expect(sentTexts({ inbox: "off", push: "off" }, both)).toEqual({
      inbox: "Not stored: the user turned it off",
      push: "Not sent: the user has push turned off",
    });
    const noDevice = { inbox: "off", push: "noDevice" } as const;
    expect(sentTexts(noDevice, { channels: ["push"], push: outbox })).toEqual({
      push: "Queued for the outbox, for no device; it leaves after 2 minutes",
    });
    expect(sentTexts(noDevice, { channels: ["push"], push }).push).toStartWith("Not sent");
  });

  test("a language a reload removed is no longer chosen", () => {
    expect(knownLocale({ locales: ["en", "ar"] }, "ar")).toBe("ar");
    expect(knownLocale({ locales: ["en"] }, "ar")).toBe("");
  });

  test("a refused input is named at its fields, and any other failure in a sentence", () => {
    const invalid = refused("RELKIT_INSPECTOR_ACTION_FAILED", {
      status: 422,
      code: "validation",
      issues: [
        { path: ["orderId"], code: "too_small" },
        { path: ["lines", 0, "sku"], code: "validation" },
        { path: [], code: "custom" },
      ],
    });
    expect(inputProblems(invalid)).toEqual([
      "orderId was refused: too small or too short.",
      "lines was refused at 0.sku: does not match the schema.",
      "The input was refused: custom.",
    ]);
    expect(notificationFailure(invalid)).toContain("does not match");
    const large = refused("RELKIT_NOTIFICATION_PAYLOAD_TOO_LARGE");
    expect(inputProblems(large)).toEqual([]);
    expect(notificationFailure(large)).toContain("larger than a provider accepts");
    expect(notificationFailure(refused("RELKIT_OTHER"))).toBe("RELKIT_OTHER");
  });
});
