import { option } from "./cli-help-builders.js";

/** Reused static project-directory flag; discovery occurs only during execution. */
export const projectRoot = option(
  "project-root",
  "string",
  "Application directory (defaults to cwd)",
);
/** Reused configuration selector; help never reads environment values. */
export const environment = option("environment", "string", "Provider environment configuration", [
  "env",
]);
/** Stage timings on dev, check and build; the format rides on the option, as `--timings=json`. */
export const timings = option(
  "timings",
  "boolean",
  "Print how long each stage took, on standard error; --timings=json prints one JSON line instead",
);
