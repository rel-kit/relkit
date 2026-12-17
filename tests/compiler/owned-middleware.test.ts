/**
 * Middleware a service owns and mounting it by name (design D16, Labs), compiled from two fixture
 * projects: `owned-middleware` holds `posthog.track` with its service's internal function, a mount of
 * it by name, a plain handler mount and a route reading the mount's data; `owned-middleware-errors`
 * holds middleware without a path in `src/routes/middleware/`, owned middleware its service does not
 * list, and a mount of a name no service owns.
 */
import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { compileProject } from "./fixture-runner.ts";

type Node = Readonly<Record<string, unknown>>;

const fixture = (name: string) => compileProject(name, resolve(import.meta.dir, "fixtures", name));

describe("middleware a service owns", () => {
  test("compiles as <service>.<word>, reaches its service's function and runs where a file mounts it", async () => {
    const result = await fixture("owned-middleware");
    expect(result.diagnostics).toEqual([]);
    const graph = JSON.parse(result.graphBytes) as {
      readonly nodes: readonly Node[];
      readonly edges: readonly Node[];
    };
    const middleware = graph.nodes
      .filter((node) => node.kind === "middleware")
      .map(({ id, path, target }) => ({ id, path, target }));
    expect(middleware).toEqual([
      { id: "analytics", path: "/orders/*", target: "posthog.track" },
      { id: "posthog.track", path: "", target: undefined },
      { id: "security", path: "*", target: undefined },
    ]);
    // `posthog.capture` is internal to `posthog`; its own middleware may call it.
    expect(graph.edges).toContainEqual({
      kind: "calls-function",
      from: "posthog.track",
      to: "posthog.capture",
    });
    const route = graph.nodes.find((node) => node.id === "route.get.orders");
    const mounted = (route?.config as { middleware: readonly Node[] }).middleware.map(
      (entry) => entry.id,
    );
    expect(mounted).toEqual(["analytics", "security"]);
    expect(result.manifest).toContain('"posthog.track": __relkit_module_');
  });

  test("reports a missing path, an unlisted owned middleware and a mount of an unknown name", async () => {
    const result = await fixture("owned-middleware-errors");
    expect(
      result.diagnostics.map(({ code, file, descriptorId }) => `${code} ${file} ${descriptorId}`),
    ).toEqual([
      "RELKIT_MISSING_TARGET src/routes/middleware/analytics.middleware.ts analytics",
      "RELKIT_MIDDLEWARE_PATH_REQUIRED src/routes/middleware/track.middleware.ts track",
      "RELKIT_MIDDLEWARE_NOT_LISTED src/services/posthog/middleware/track.middleware.ts posthog.track",
    ]);
    const [missing, path, unlisted] = result.diagnostics;
    expect(missing?.message).toContain('"analytics.trak"');
    expect(path?.suggestion).toContain("give it a path");
    expect(path?.suggestion).toContain("src/services/<service>/middleware/");
    expect(unlisted?.suggestion).toContain("middleware list of defineService");
  });
});
