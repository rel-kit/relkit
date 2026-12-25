"use client";

import { DetailList } from "../../components/blocks/details";
import { Section } from "../../components/blocks/section";
import { preferenceText, pushDestinationText, pushTimingText } from "../../lib/notification-model";
import type { InspectorNotification } from "../../lib/notification.types";

/** What the notification's file and the application's configuration say of it. */
export function NotificationDefinition({
  notification,
}: {
  readonly notification: InspectorNotification;
}) {
  const { channels, urgency, locales, defaultLocale, sensitiveFields, push } = notification;
  const others = locales.filter((locale) => locale !== defaultLocale);
  return (
    <Section id="notification-definition" title="Definition">
      <DetailList
        items={[
          { label: "Channels", value: channels.join(", "), mono: true },
          { label: "Preference", value: preferenceText(notification) },
          { label: "Urgency", value: urgency, mono: true },
          { label: "Languages", value: [`${defaultLocale} (default)`, ...others].join(", ") },
          ...(sensitiveFields.length === 0
            ? []
            : [{ label: "Hidden in history", value: sensitiveFields.join(", "), mono: true }]),
          ...(push === null
            ? []
            : [
                { label: "Push goes", value: pushDestinationText(push) },
                { label: "Push leaves", value: pushTimingText(push) },
                { label: "Worth delivering for", value: push.ttl },
              ]),
        ]}
      />
    </Section>
  );
}
