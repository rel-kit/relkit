/**
 * The mounts a package's own files suggest for an exported service (design D16, Labs): a middleware
 * file that mounts owned middleware of the service or a sibling, and a route file under
 * `src/routes/<service>/` that calls a function of the service or a sibling. A raw handler route and a
 * route that names a function of no exported service are left out, each with the reason the build
 * prints.
 */
import { nameOfStoredId } from "relkit/contracts";
import type { ExportSuggestedMount } from "relkit/services";
import { serviceOf, type LibraryGraph, type LibraryNode } from "./library-graph.js";

/** The suggested mounts of one service, and the route files left out with why. */
export interface SuggestedMounts {
  readonly mounts: readonly ExportSuggestedMount[];
  readonly skipped: readonly string[];
}

/**
 * Collects the suggested mounts of an exported service.
 * @param graph - The checked graph.
 * @param service - Stored ID of the service.
 * @param allowed - Stored IDs of the service and its siblings.
 * @returns Mounts sorted by kind, path and target, and the files left out.
 */
export function suggestedMounts(
  graph: LibraryGraph,
  service: string,
  allowed: ReadonlySet<string>,
): SuggestedMounts {
  const owner = new Map(graph.nodes.map((node) => [node.id, serviceOf(node)]));
  const mounts: ExportSuggestedMount[] = [];
  const skipped: string[] = [];
  const base = `src/routes/${service}/`;
  for (const node of graph.nodes) {
    if (node.kind === "middleware" && typeof node["target"] === "string") {
      const target = node["target"];
      if (allowed.has(target.split(".")[0] ?? ""))
        mounts.push({
          kind: "middleware",
          target: nameOfStoredId(target),
          path: String(node["path"]),
        });
      continue;
    }
    if (node.kind !== "trigger" || node["triggerType"] !== "http") continue;
    const file = sourceFile(node);
    if (!file.startsWith(base)) continue;
    const config = (node["config"] ?? {}) as Readonly<Record<string, unknown>>;
    if (config["rawHandler"] === true) {
      skipped.push(`${file}: a raw handler route has no function to name`);
      continue;
    }
    const target = String(node["targetFunctionId"]);
    if (!allowed.has(owner.get(target) ?? "")) {
      skipped.push(`${file}: it names ${nameOfStoredId(target)}, which no exported service has`);
      continue;
    }
    mounts.push(routeMount(service, target, config));
  }

  return {
    mounts: mounts.sort((left, right) => mountKey(left).localeCompare(mountKey(right))),
    skipped: [...new Set(skipped)].sort(),
  };
}

/** A route mount, with its path relative to `/<service>` (the route folder's path) and its other options. */
function routeMount(
  service: string,
  target: string,
  config: Readonly<Record<string, unknown>>,
): ExportSuggestedMount {
  const { method, path } = config;
  const options = Object.fromEntries(
    AUTHORED_OPTIONS.filter((key) => config[key] !== undefined && config[key] !== null).map(
      (key) => [key, config[key]],
    ),
  );
  const prefix = `/${service}`;
  const written = typeof path === "string" ? path : "/";
  const full = written === prefix ? `${prefix}/` : written;
  const relative = full.startsWith(`${prefix}/`) ? full.slice(prefix.length) : full;

  return {
    kind: "route",
    target: nameOfStoredId(target),
    method: String(method),
    path: relative,
    options,
  };
}

/**
 * The route options an importer writes again when it mounts the route; the graph's other entries,
 * such as response schemas and resolved paths, are derived from the target and the mount.
 */
const AUTHORED_OPTIONS = ["auth", "rateLimit", "maxBodyBytes", "timeoutMs", "stream"] as const;

/** The sort key of a mount. */
function mountKey(mount: ExportSuggestedMount): string {
  return `${mount.kind} ${mount.path} ${mount.kind === "route" ? mount.method : ""} ${mount.target}`;
}

/** The project-relative source file of a node. */
function sourceFile(node: LibraryNode): string {
  const source = node["source"] as { readonly file?: unknown } | undefined;
  return typeof source?.file === "string" ? source.file.replaceAll("\\", "/") : "";
}
