/**
 * The shapes the same-ID check reads: the parts of `relkit check`'s generated graph, OpenAPI
 * document and client contract it compares, and its own snapshot. Unknown fields are ignored, so
 * a newer generator still decodes; a missing section fails the decode instead of comparing as empty.
 */
import { Schema } from "effect";

const Text = Schema.optional(Schema.String);

/** A graph node, with only the fields an identity is read from. */
export const GraphNode = Schema.Struct({
  kind: Schema.String,
  id: Schema.String,
  jobId: Text,
  name: Text,
  profile: Text,
  stateProfile: Text,
  // A provider's capability is a string; a service's is an object.
  capability: Schema.optional(Schema.Json),
  invocationMode: Text,
  // A channel's events are a map keyed by event; a service's are a list.
  events: Schema.optional(Schema.Json),
  schedules: Schema.optional(Schema.NullOr(Schema.Array(Schema.Struct({ id: Text })))),
});

/** A graph edge, with only the fields a resolved entry is read from. */
export const GraphEdge = Schema.Struct({
  from: Schema.String,
  kind: Schema.String,
  to: Schema.String,
});

/** The graph a check writes to `application.graph.json`. */
export const Graph = Schema.Struct({
  nodes: Schema.Array(GraphNode),
  edges: Schema.Array(GraphEdge),
});

/** The OpenAPI document; each path maps methods (and possibly shared fields) to values. */
export const OpenApi = Schema.Struct({
  paths: Schema.Record(Schema.String, Schema.Record(Schema.String, Schema.Json)),
});

/** The client contract: its routes and the client names of jobs. */
export const ClientContract = Schema.Struct({
  routes: Schema.Array(
    Schema.Struct({ routeId: Schema.String, selector: Schema.String, functionId: Text }),
  ),
  nameToId: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});

const Records = <Fields extends Schema.Struct.Fields>(fields: Fields) =>
  Schema.Array(Schema.Struct(fields));

/** One application's identities; each section is a sorted list. */
export const SameIdSnapshot = Schema.Struct({
  ids: Records({ kind: Schema.String, id: Schema.String }),
  routes: Records({ route: Schema.String, selector: Schema.String, target: Schema.String }),
  openapi: Schema.Array(Schema.String),
  clientNames: Records({ name: Schema.String, id: Schema.String }),
  jobs: Records({ id: Schema.String, name: Schema.String }),
  entries: Schema.Array(Schema.String),
  features: Records({ kind: Schema.String, id: Schema.String, entry: Schema.String }),
  // The entry every feature resolves to, by the selection rule: each `uses-provider-profile` edge.
  resolved: Records({ feature: Schema.String, capability: Schema.String, entry: Schema.String }),
  channelEvents: Records({ channel: Schema.String, event: Schema.String }),
  schedules: Records({ job: Schema.String, schedule: Schema.String }),
});

/** A decoded snapshot. */
export type SameIdSnapshot = typeof SameIdSnapshot.Type;
/** A decoded graph node. */
export type GraphNode = typeof GraphNode.Type;
