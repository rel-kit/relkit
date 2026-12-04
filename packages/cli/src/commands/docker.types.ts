/** Types of `relkit docker`: the parsed invocation, the detected project and the written files. */
import type { RuntimeName } from "relkit/runtime";

/** Package manager a supported lockfile selects. */
export type DockerManager = "bun" | "npm" | "pnpm";

/** Parsed `relkit docker` options. */
export interface DockerInvocation {
  readonly projectRoot: string;
  readonly runtime?: RuntimeName;
  readonly force: boolean;
}

/** What the Dockerfile is rendered from, detected beside the project's `package.json`. */
export interface DockerPlan {
  readonly runtime: RuntimeName;
  readonly manager: DockerManager;
  readonly lockfile: "bun.lock" | "package-lock.json" | "pnpm-lock.yaml";
  /** The manager's own configuration files found in the project, copied before the install. */
  readonly managerFiles: readonly string[];
  /** Whether a `patches` folder is copied before the install. */
  readonly patches: boolean;
  /** Exact pnpm release; used only when `manager` is `pnpm`. */
  readonly pnpmVersion: string;
}

/** One generated file, relative to the project root. */
export interface DockerFile {
  readonly path: string;
  readonly content: string;
}

/** What happened to one file. */
export interface DockerFileReport {
  readonly path: string;
  readonly status: "created" | "replaced" | "unchanged";
}
