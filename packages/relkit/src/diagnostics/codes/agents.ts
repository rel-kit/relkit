/** Codes the check reports on an agent's definition. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const agentCodes = [
  {
    code: "RELKIT_AGENT_CONTROL_INVALID",
    title: "Agent is missing the approve control",
    happened:
      "An agent exposed to clients uses a tool that needs approval, but the agent does not declare the `approve` control.",
    fix: 'Add `"approve"` to the agent\'s client controls, or set the tool\'s `approval` to `"never"` if it does not need approval.',
  },
  {
    code: "RELKIT_AGENT_PROMPT_INVALID",
    title: "Agent prompt has no ID",
    happened:
      "An agent's `instructions` is a prompt made with `definePrompt` that has no `id`, and no file under `src/` exports it. RelKit names such a prompt by its export, so this one has no ID.",
    fix: "Export the prompt from a file under `src/`, such as `src/services/<service>/prompts/<name>.prompt.ts`, and import it in the agent. Or give the prompt an `id`, or pass the text itself as `instructions`.",
  },
  {
    code: "RELKIT_AGENT_TOOL_INVALID",
    title: "Agent tool is invalid",
    happened:
      "An agent's `tools` option is not an array, or one of its entries does not point to a tool defined in your app.",
    fix: "Pass `tools` as an array of tools made with `defineTool`, and check that each one is exported from a file under `src/`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
