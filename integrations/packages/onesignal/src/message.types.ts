/**
 * The fields of OneSignal's create-message request that a notification may set, in OneSignal's own
 * names. The one source is https://documentation.onesignal.com/reference/push-notification; a field
 * that is newer than these types goes in `raw`.
 */
import type { JsonValue } from "relkit/contracts";

type JsonObject = Readonly<Record<string, JsonValue>>;

/**
 * A text by language, with OneSignal's codes, such as `en`, `ar` and `zh-Hans`. `en` is needed in a
 * text of its own; one laid over RelKit's may name a single language:
 * https://documentation.onesignal.com/docs/en/multi-language-messaging
 * @example const contents: OneSignalText = { en: "Your parcel left", ar: "غادر طردك" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type OneSignalText = Readonly<Record<string, string>>;

/**
 * One condition of a filter, or the word between two. OneSignal joins two conditions with `AND`
 * where no word stands between them.
 * @example const filter: OneSignalFilter = { field: "tag", key: "level", relation: ">", value: "3" };
 * @experimental Notifications are Labs and can change in any release.
 */
export type OneSignalFilter =
  | {
      readonly field:
        | "tag"
        | "last_session"
        | "first_session"
        | "session_count"
        | "session_time"
        | "language"
        | "app_version"
        | "location"
        | "country";
      /** Needed by every field but `location`. */
      readonly relation?:
        | "="
        | "!="
        | ">"
        | "<"
        | "exists"
        | "not_exists"
        | "in_array"
        | "not_in_array"
        | "time_elapsed_gt"
        | "time_elapsed_lt";
      readonly key?: string;
      readonly value?: string;
      /** Hours, for `last_session` and `first_session`. */
      readonly hours_ago?: string;
      /** Meters around `lat` and `long`, for `location`. */
      readonly radius?: string;
      readonly lat?: string;
      readonly long?: string;
    }
  | { readonly operator: "AND" | "OR" };

/**
 * What `channels.push.provider` takes for a notification of a `onesignal()` entry: OneSignal's
 * create-message request without its receiver. It is laid over the request the adapter builds, and a
 * field here wins. Beside a `template_id` the adapter leaves its own `headings` and `contents` out,
 * for OneSignal would show them in place of the template's.
 * @example
 * const provider: OneSignalFields = { android_channel_id: "orders", ios_sound: "bell.wav" };
 * @experimental Notifications are Labs and can change in any release.
 */
export interface OneSignalFields {
  readonly contents?: OneSignalText;
  readonly headings?: OneSignalText;
  readonly subtitle?: OneSignalText;
  /** At most 128 characters. */
  readonly name?: string;
  readonly template_id?: string;
  readonly custom_data?: JsonObject;
  readonly ios_attachments?: Readonly<Record<string, string>>;
  readonly big_picture?: string;
  readonly huawei_big_picture?: string;
  readonly adm_big_picture?: string;
  readonly chrome_web_image?: string;
  readonly small_icon?: string;
  readonly huawei_small_icon?: string;
  readonly adm_small_icon?: string;
  readonly large_icon?: string;
  readonly huawei_large_icon?: string;
  readonly adm_large_icon?: string;
  readonly chrome_web_icon?: string;
  readonly firefox_icon?: string;
  readonly chrome_web_badge?: string;
  readonly android_channel_id?: string;
  readonly existing_android_channel_id?: string;
  readonly huawei_channel_id?: string;
  readonly huawei_existing_channel_id?: string;
  readonly huawei_category?: string;
  readonly huawei_msg_type?: "message" | "data";
  readonly huawei_bi_tag?: string;
  readonly huawei_badge_class?: string;
  readonly huawei_badge_set_num?: number;
  readonly huawei_badge_add_num?: number;
  readonly priority?: 5 | 10;
  readonly ios_interruption_level?: "active" | "passive" | "time_sensitive" | "critical";
  readonly ios_sound?: string;
  readonly ios_badgeType?: "None" | "SetTo" | "Increase";
  readonly ios_badgeCount?: number;
  readonly android_accent_color?: string;
  readonly huawei_accent_color?: string;
  readonly url?: string;
  readonly app_url?: string;
  readonly web_url?: string;
  readonly target_content_identifier?: string;
  /** The buttons of Android and iOS, three at most. */
  readonly buttons?: readonly {
    readonly id: string;
    readonly text: string;
    readonly icon?: string;
    readonly icon_type?: "custom" | "system";
  }[];
  /** The buttons of browsers, two at most. */
  readonly web_buttons?: readonly {
    readonly id: string;
    readonly text: string;
    readonly url: string;
  }[];
  readonly thread_id?: string;
  readonly ios_relevance_score?: number;
  readonly android_group?: string;
  readonly adm_group?: string;
  /** Seconds, at most 2,419,200. */
  readonly ttl?: number;
  readonly collapse_id?: string;
  readonly web_push_topic?: string;
  readonly data?: JsonObject;
  readonly content_available?: boolean;
  readonly ios_category?: string;
  readonly apns_push_type_override?: string;
  readonly isIos?: boolean;
  readonly isAndroid?: boolean;
  readonly isHuawei?: boolean;
  readonly isAnyWeb?: boolean;
  readonly isChromeWeb?: boolean;
  readonly isFirefox?: boolean;
  readonly isSafari?: boolean;
  readonly isWP_WNS?: boolean;
  readonly isAdm?: boolean;
  /** The time OneSignal sends it at, such as `"2027-01-15 09:00:00 GMT+0200"`. */
  readonly send_after?: string;
  readonly delayed_option?: string;
  readonly delivery_time_of_day?: string;
  readonly throttle_rate_per_minute?: number;
  readonly enable_frequency_cap?: boolean;
  /** Fields of the request that these types do not know. Laid on last and not checked. */
  readonly raw?: JsonObject;
}

type OneWay<Way extends string, Shape> = Shape & {
  readonly [
    Other in Exclude<
      "included_segments" | "filters" | "include_aliases" | "include_subscription_ids",
      Way
    >
  ]?: never;
};

/**
 * An audience OneSignal has itself, sent as written and without the entry's `groupPrefix`. OneSignal
 * takes one way of targeting in a message.
 * @example const audience: OneSignalAudience = { included_segments: ["Active Subscriptions"] };
 * @experimental Notifications are Labs and can change in any release.
 */
export type OneSignalAudience =
  | OneWay<
      "included_segments",
      {
        readonly included_segments: readonly string[];
        readonly excluded_segments?: readonly string[];
      }
    >
  | OneWay<
      "filters",
      { readonly filters: readonly OneSignalFilter[]; readonly excluded_segments?: never }
    >
  | OneWay<
      "include_aliases",
      {
        /** The IDs of users by the name of their alias, such as `external_id`; 20,000 at most. */
        readonly include_aliases: Readonly<Record<string, readonly string[]>>;
        readonly excluded_segments?: never;
      }
    >
  | OneWay<
      "include_subscription_ids",
      {
        readonly include_subscription_ids: readonly string[];
        readonly excluded_segments?: never;
      }
    >;
