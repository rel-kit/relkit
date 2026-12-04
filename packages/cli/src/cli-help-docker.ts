/**
 * Static help, completion and generated-reference metadata for `relkit docker`.
 * The parser in cli-command-docker.ts reads these option names; nothing here
 * reads the project or writes a file.
 */
import { command, example, option } from "./cli-help-builders.js";
import { projectRoot } from "./cli-help-options.js";

/**
 * Writes the Dockerfile and `.dockerignore` that build the application's image from source, and the
 * `compose.yaml` and `.env.local` values of the development services its stores need.
 */
export const dockerHelp = command(
  "docker",
  "Write the Dockerfile and .dockerignore that build the application's image, and a compose.yaml with the services its stores need",
  "relkit docker",
  {
    examples: [
      example("relkit docker", "Write the files for the runtime the lockfile selects"),
      example("relkit docker --runtime node", "Run the image on Node.js, even with a bun.lock"),
      example("relkit docker --force", "Replace a Dockerfile or .dockerignore that differs"),
      example(
        "relkit docker && docker compose up -d",
        "Start Postgres, Redis or MinIO for the database, cache and storage entries",
      ),
    ],
    options: [
      projectRoot,
      option(
        "runtime",
        "choice",
        "Runtime the image runs (default: bun with bun.lock, node with package-lock.json or pnpm-lock.yaml)",
        [],
        ["bun", "node"],
      ),
      option(
        "force",
        "boolean",
        "Replace a Dockerfile or .dockerignore that differs; a compose.yaml that differs is never replaced",
      ),
    ],
  },
);
