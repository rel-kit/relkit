/**
 * The text of a notification for one channel (design D4): `content` is called with the validated
 * input, and what it returns is checked before anything is written. A link leads into the
 * application or to an `https:` address, so that no input can make one that runs a script.
 */
import { s, validateSync, type InferOutput } from "../schema/index.js";
import type {
  NotificationContentContext,
  NotificationDescriptorAny,
} from "./define-notification.types.js";
import { NotificationContentError } from "./runtime-errors.js";
import { textRecord } from "./service/text-record.js";

/** One `/`, and neither a second one nor the `\` a browser reads as one. */
const PATH = /^\/(?![/\\])/u;
/** What a browser drops from an address before it reads it. */
const IGNORED = /[\t\n\r]/u;

/** What a channel takes, and what the inbox keeps. */
export const notificationContent = s.object({
  title: s.string().refine((text) => text.trim() !== "", "Expected text"),
  body: s.string().optional(),
  url: s
    .string()
    .refine((url) => isLink(url), "Expected a path that begins with one /, or an https: address")
    .optional(),
  imageUrl: s.string().refine(isHttps, "Expected an https: address").optional(),
  data: textRecord.optional(),
});

/** The text of a notification, checked. */
export type RenderedNotification = InferOutput<typeof notificationContent>;

/**
 * Renders a notification for one channel.
 * @param name - The notification's name, for a failure.
 * @param notification - The notification.
 * @param input - The validated input.
 * @param context - The channel and the language.
 * @returns The text.
 * @throws NotificationContentError when `content` throws or returns what the channel cannot show.
 */
export function renderNotification(
  name: string,
  notification: NotificationDescriptorAny,
  input: unknown,
  context: NotificationContentContext,
): RenderedNotification {
  const refuse = (problem: string) => new NotificationContentError(name, context.channel, problem);
  const content = writtenBy(notification, input, context, refuse);
  if (content instanceof Promise) throw refuse("It is asynchronous");
  const result = validateSync(notificationContent, content as never);
  if ("value" in result) return result.value as RenderedNotification;

  const { path = [], message = "Malformed" } = result.issues[0] ?? {};
  const field = path.map((part) => String(typeof part === "object" ? part.key : part)).join(".");
  throw refuse(field === "" ? message : `${field}: ${message}`);
}

/** Calls `content`. What it throws may quote the input, so only the error's name is kept. */
function writtenBy(
  notification: NotificationDescriptorAny,
  input: unknown,
  context: NotificationContentContext,
  refuse: (problem: string) => NotificationContentError,
): unknown {
  try {
    return notification.content(input, context);
  } catch (cause) {
    throw refuse(`It threw ${cause instanceof Error ? cause.name : "a value"}`);
  }
}

function isLink(url: string): boolean {
  return !IGNORED.test(url) && (PATH.test(url) || isHttps(url));
}

function isHttps(url: string): boolean {
  return /^https:\/\//iu.test(url) && URL.canParse(url);
}
