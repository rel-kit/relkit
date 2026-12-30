/** Codes reported by `relkit docker`, which writes the Dockerfile and `.dockerignore` of an application. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const dockerCodes = [
  {
    code: "RELKIT_DOCKER_CONFIG_UNREADABLE",
    title: "relkit docker could not read the application's stores",
    happened:
      "`relkit docker` reads `relkit.config.ts` as source, without running it, to find the stores that `compose.yaml` starts. It found no `defineApp` call it can read, so it wrote no `compose.yaml`.",
    fix: "Export `defineApp({ ... })` with an object literal from `relkit.config.ts`, then run `relkit docker` again.",
  },
  {
    code: "RELKIT_DOCKER_FILE_CONFLICT",
    title: "relkit docker would overwrite a different file",
    happened:
      "`relkit docker` found a `Dockerfile` or `.dockerignore` that already exists with different content, so it wrote nothing. The files are yours once written, and RelKit never rewrites them on its own.",
    fix: "Compare the existing file with what `relkit docker` writes, keep any change you still want, then run `relkit docker --force` to replace it.",
  },
  {
    code: "RELKIT_DOCKER_LOCKFILE_REQUIRED",
    title: "relkit docker needs one supported lockfile beside package.json",
    happened:
      "`relkit docker` builds the image from the project's lockfile and found none it supports beside the project's `package.json`: no lockfile, more than one, a `yarn.lock` or `bun.lockb`, or only a lockfile in a workspace root above the project. `--runtime bun` also needs `bun.lock`.",
    fix: "Install the application on its own with Bun, npm or pnpm so its folder has exactly one of `bun.lock`, `package-lock.json` or `pnpm-lock.yaml`, then run `relkit docker` again. With npm or pnpm, run the image on Node with `--runtime node`.",
  },
  {
    code: "RELKIT_DOCKER_USAGE",
    title: "relkit docker was run with invalid options",
    happened:
      "`relkit docker` was given an option it does not take, or the project root has no `package.json`.",
    fix: "Run `relkit docker` in the application's folder, or pass `--project-root`, with `--runtime bun|node` and `--force` only.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
