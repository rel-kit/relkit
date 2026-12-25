/**
 * The graph data of a notification (Labs): its input schema, examples, channels and the choices that
 * decide who gets it. The descriptor holds the defaults applied, so the graph shows what it does.
 */
import { clean } from "./normalize-graph-utils.js";
import { pushOf } from "./normalize-graph-app.js";
import { orderedExamples } from "./normalize-graph-templates.js";
import { schema, text } from "./normalize-graph-node-support.js";
import type { NormalizedDescriptor, NormalizationWork } from "./normalize-types.js";
import { isRecord } from "./normalize-utils.js";

/**
 * Projects the graph fields of a notification.
 * @param descriptor - Normalized `notification` descriptor.
 * @param work - Invocation-owned normalization state holding the schema index.
 * @returns The node fields beside `id`, `kind`, `source` and `domainId`.
 * @experimental Notifications are Labs and can change in any release.
 */
export function notificationNodeData(
  descriptor: NormalizedDescriptor,
  work: NormalizationWork,
): Record<string, unknown> {
  const value = isRecord(descriptor.value) ? descriptor.value : {};
  const channels = isRecord(value.channels) ? value.channels : {};
  const push = pushOf(value);
  const profile = text(push?.profile);

  return {
    input: schema(work, descriptor, "input"),
    ...(isRecord(value.examples)
      ? { examples: orderedExamples(value.examples, value.exampleOrder) }
      : {}),
    channels: [...(channels.inbox === true ? ["inbox"] : []), ...(push ? ["push"] : [])],
    ...(value.preference === undefined ? {} : { preference: value.preference }),
    urgency: value.urgency,
    broadcast: value.broadcast === true,
    ...(Array.isArray(value.sensitiveFields)
      ? { sensitiveFields: clean(value.sensitiveFields) }
      : {}),
    ...(profile === undefined ? {} : { profile }),
  };
}
