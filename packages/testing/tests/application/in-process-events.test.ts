/**
 * An application whose events have no store publishes them in a test application as it does in its
 * server: the event's client is the in-process provider the registry starts for its profile, so a
 * function that publishes does not fail with `RELKIT_EVENT_PROFILE_UNKNOWN`.
 */
import { expect, it } from "@effect/vitest";
import { GRAPH_VERSION } from "relkit/contracts";
import type { ApplicationGraph } from "relkit/graph";
import { withApplication } from "./entry-fakes.fixture.js";

const source = { file: "src/services/shop/events/done.event.ts", line: 1, column: 1 } as const;

const graph: ApplicationGraph = {
  contractVersion: GRAPH_VERSION,
  appId: "in-process-events",
  nodes: [
    { kind: "app", id: "app.in-process-events", source } as never,
    { kind: "event", id: "shop.done", source, version: 1, input: null, profile: "default" },
  ],
  edges: [],
};

it.effect("gives an event with no store the in-process provider of its profile", () =>
  withApplication({}, graph, { fakes: "all" }, ({ fakes }) => {
    const client = fakes.clients.events?.["shop.done"] as
      { readonly publish?: unknown; readonly registerTrigger?: unknown } | undefined;
    expect(typeof client?.publish).toBe("function");
    expect(typeof client?.registerTrigger).toBe("function");
  }),
);
