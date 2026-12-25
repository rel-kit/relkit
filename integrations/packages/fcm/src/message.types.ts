/**
 * The fields of FCM's `Message` that a notification may set, in FCM's own names. The one source is
 * https://firebase.google.com/docs/reference/fcm/rest/v1/projects.messages; a field that is newer
 * than these types goes in `raw`.
 */
import type { JsonValue } from "relkit/contracts";

type JsonObject = Readonly<Record<string, JsonValue>>;
type StringMap = Readonly<Record<string, string>>;

/**
 * The basic text of every platform. RelKit writes it from `content`.
 * @example const notification: FcmNotification = { title: "Your parcel left" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmNotification {
  readonly title?: string;
  readonly body?: string;
  readonly image?: string;
}

/**
 * The label that Firebase's delivery reports group messages by.
 * @example const options: FcmMessageOptions = { analytics_label: "orders" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmMessageOptions {
  /** 1 to 50 of the characters `a-z`, `A-Z`, `0-9`, `-`, `_`, `.`, `~` and `%`. */
  readonly analytics_label?: string;
}

/**
 * How Android shows the notification. A duration is text in seconds, such as `"3.5s"`.
 * @example const notification: FcmAndroidNotification = { channel_id: "orders", sound: "default" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmAndroidNotification {
  readonly title?: string;
  readonly body?: string;
  readonly icon?: string;
  readonly color?: string;
  readonly sound?: string;
  readonly tag?: string;
  readonly click_action?: string;
  readonly body_loc_key?: string;
  readonly body_loc_args?: readonly string[];
  readonly title_loc_key?: string;
  readonly title_loc_args?: readonly string[];
  readonly channel_id?: string;
  readonly ticker?: string;
  readonly sticky?: boolean;
  readonly event_time?: string;
  readonly local_only?: boolean;
  readonly notification_priority?:
    | "PRIORITY_UNSPECIFIED"
    | "PRIORITY_MIN"
    | "PRIORITY_LOW"
    | "PRIORITY_DEFAULT"
    | "PRIORITY_HIGH"
    | "PRIORITY_MAX";
  readonly default_sound?: boolean;
  readonly default_vibrate_timings?: boolean;
  readonly default_light_settings?: boolean;
  readonly vibrate_timings?: readonly string[];
  readonly visibility?: "VISIBILITY_UNSPECIFIED" | "PRIVATE" | "PUBLIC" | "SECRET";
  readonly notification_count?: number;
  readonly light_settings?: {
    readonly color: {
      readonly red?: number;
      readonly green?: number;
      readonly blue?: number;
      readonly alpha?: number;
    };
    readonly light_on_duration: string;
    readonly light_off_duration: string;
  };
  readonly image?: string;
  readonly proxy?: "PROXY_UNSPECIFIED" | "ALLOW" | "DENY" | "IF_PRIORITY_LOWERED";
}

/**
 * Options of Android devices.
 * @example const android: FcmAndroidConfig = { notification: { channel_id: "orders" } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmAndroidConfig {
  readonly collapse_key?: string;
  readonly priority?: "NORMAL" | "HIGH";
  /** Seconds as text, such as `"3600s"`; four weeks at most. */
  readonly ttl?: string;
  readonly restricted_package_name?: string;
  readonly data?: StringMap;
  readonly notification?: FcmAndroidNotification;
  readonly fcm_options?: FcmMessageOptions;
  readonly direct_boot_ok?: boolean;
  readonly bandwidth_constrained_ok?: boolean;
  readonly restricted_satellite_ok?: boolean;
}

/**
 * The second form of the Android options. FCM refuses a message with both, so the adapter leaves its
 * own `android` out beside it, and with that RelKit's urgency, lifetime and `collapseKey`.
 * @example const android: FcmAndroidConfigV2 = { ttl: "3600s", background_sync: {} };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmAndroidConfigV2 {
  readonly collapse_key?: string;
  readonly ttl?: string;
  readonly restricted_package_name?: string;
  readonly data?: StringMap;
  readonly fcm_options?: FcmMessageOptions;
  readonly direct_boot_ok?: boolean;
  readonly bandwidth_constrained_ok?: boolean;
  readonly restricted_satellite_ok?: boolean;
  readonly remote_notification?: {
    readonly mutable_content?: boolean;
    readonly use_as_v1_data_message?: boolean;
    readonly notification?: Omit<FcmAndroidNotification, "proxy"> & { readonly id?: number };
  };
  readonly background_sync?: JsonObject;
}

/**
 * Options of browsers. `notification` takes any option of the browser's `Notification`.
 * @example const webpush: FcmWebpushConfig = { notification: { icon: "/icons/order.png" } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmWebpushConfig {
  readonly headers?: StringMap;
  readonly data?: StringMap;
  readonly notification?: JsonObject;
  readonly fcm_options?: FcmMessageOptions & {
    /** The page a click opens; `https:` only. */
    readonly link?: string;
  };
}

/**
 * Options of Apple devices: the headers and the payload of the push service itself.
 * @example const apns: FcmApnsConfig = { payload: { aps: { badge: 1, sound: "default" } } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmApnsConfig {
  readonly headers?: StringMap;
  readonly payload?: JsonObject;
  readonly fcm_options?: FcmMessageOptions & { readonly image?: string };
  readonly live_activity_token?: string;
}

/**
 * What `channels.push.provider` takes for a notification of an `fcm()` entry: FCM's message without
 * its receiver. It is laid over the message the adapter builds, and a field here wins.
 * @example
 * const provider: FcmFields = { android: { notification: { channel_id: "orders" } } };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface FcmFields {
  readonly data?: StringMap;
  readonly notification?: FcmNotification;
  readonly android?: FcmAndroidConfig;
  readonly android_v2?: FcmAndroidConfigV2;
  readonly webpush?: FcmWebpushConfig;
  readonly apns?: FcmApnsConfig;
  readonly fcm_options?: FcmMessageOptions;
  /** Fields of the message that these types do not know. Laid on last and not checked. */
  readonly raw?: JsonObject;
}

/**
 * An audience FCM has itself: one topic, or a condition over at most five topics. It is sent as
 * written, without the entry's `groupPrefix`.
 * @example const audience: FcmAudience = { condition: "'news' in topics && 'ar' in topics" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type FcmAudience =
  | { readonly topic: string; readonly condition?: never }
  | { readonly condition: string; readonly topic?: never };
