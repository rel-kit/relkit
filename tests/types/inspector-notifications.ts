/**
 * The Notifications page of the Inspector states the bridge's answers itself, since the application
 * may not import `relkit/inspector-api`. What the bridge answers fits the page's types.
 */
import type * as Bridge from "relkit/inspector-api";
import type * as Page from "../../apps/inspector/lib/notification.types.ts";

declare const detail: Bridge.InspectorNotificationDetail;
declare const preview: Bridge.InspectorNotificationPreview;
declare const sent: Bridge.InspectorNotificationSent;
declare const outbox: Bridge.InspectorPushOutbox;
declare const deliveries: Bridge.InspectorNotificationDeliveries;

detail satisfies Page.InspectorNotificationDetail;
preview satisfies Page.InspectorNotificationPreview;
sent satisfies Page.InspectorNotificationSent;
outbox satisfies Page.InspectorPushOutbox;
deliveries satisfies Page.InspectorNotificationDeliveries;
