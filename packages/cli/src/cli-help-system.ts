import { argument, command, option } from "./cli-help-builders.js";
import { environment, projectRoot } from "./cli-help-options.js";

/** Static graph command metadata; no application graph is read to render help. */
export const graph = command(
  "graph",
  "Inspect deterministic application graphs",
  "relkit graph <command>",
  {
    commands: [
      command(
        "print",
        "Print a canonical graph with services and resolved source IDs",
        "relkit graph print [graph]",
        {
          options: [projectRoot],
          arguments: [argument("graph", false, "Graph JSON path")],
        },
      ),
      command("check", "Validate a graph and optional hash", "relkit graph check [graph]", {
        options: [projectRoot, option("hash", "string", "Expected sha256 graph hash")],
        arguments: [argument("graph", false, "Graph JSON path")],
      }),
      command(
        "diff",
        "Compare graph compatibility, including inferred identity moves",
        "relkit graph diff <before> <after>",
        {
          options: [projectRoot],
          arguments: [
            argument("before", true, "Previous graph path"),
            argument("after", true, "Next graph path"),
          ],
        },
      ),
    ],
  },
);

/** Static environment command metadata without reading or exposing user values. */
export const env = command(
  "env",
  "Inspect value-free environment contracts",
  "relkit env <command>",
  {
    commands: [
      command("check", "Validate environment values", "relkit env check", {
        options: [projectRoot, environment],
      }),
      command("list", "List environment value status", "relkit env list", {
        options: [projectRoot, environment],
      }),
      command("explain", "Explain one environment variable", "relkit env explain <name>", {
        options: [projectRoot, environment],
        arguments: [argument("name", true, "Environment variable name")],
      }),
      command("example", "Render or write a safe .env example", "relkit env example", {
        options: [
          projectRoot,
          environment,
          option("path", "string", "Output path", ["file"]),
          option("write", "boolean", "Write the rendered example"),
        ],
      }),
    ],
  },
);
