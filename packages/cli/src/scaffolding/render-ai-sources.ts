/** Renders explicit native agent and tool source using the selected service layout; generated imports name the integration that owns SDK execution. */

import { idLine } from "./domain-artifact.js";
import { sourceImport, type DomainArtifact } from "./domain-planning.js";

/**
 * Renders tool Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param target - The name of the function the tool calls (design D10).
 * @param sideEffect - Side-effect category declared by the generated tool.
 * @param approval - Approval policy declared by the generated tool.
 * @returns TypeScript defining the tool on its function's name with the selected effect/approval policy.
 */
export function toolSource(
  artifact: DomainArtifact,
  target: string,
  sideEffect: "none" | "read" | "write" | "external",
  approval: "never" | "on-write" | "always",
): string {
  return `import { defineTool } from "relkit/tools";

export const ${artifact.binding} = defineTool({${idLine(artifact)}
  target: "${target}",
  description: "${artifact.name.input}",
  sideEffect: "${sideEffect}",
  approval: "${approval}",
  timeoutMs: 2_000,
});
`;
}

/**
 * Renders agent Source as source text without executing user modules.
 * @param artifact - Normalized artifact identity, source path, binding and export metadata.
 * @param model - Selected model profile/ID, or undefined for the deterministic offline model.
 * @param tools - The names of the tools the agent may call (design D10).
 * @param instructions - Inline instruction text or resolved prompt import metadata.
 * @returns TypeScript declaring the agent, resolved tools/instructions and selected or offline model.
 */
export function agentSource(
  artifact: DomainArtifact,
  model: string | undefined,
  tools: readonly string[],
  instructions: {
    readonly text?: string;
    readonly binding?: string;
    readonly module?: string;
    readonly exportKind?: "default" | "named" | undefined;
  },
): string {
  // A prompt may share the agent's word, so it is then imported under a name with its kind.
  const local = (binding: string, kind: string) =>
    binding === artifact.binding ? `${binding}${kind}` : binding;
  const imports = [
    `import { defineAgent } from "relkit/agents";`,
    `import { langchain } from "@relkit/langchain";`,
    `import { s } from "relkit/schema";`,
    ...(model === undefined ? [`import { FakeToolCallingModel } from "langchain";`] : []),
    ...(instructions.binding && instructions.module
      ? [
          sourceImport(
            instructions.binding,
            instructions.module,
            instructions.exportKind,
            local(instructions.binding, "Prompt"),
          ),
        ]
      : []),
  ];
  const prompt =
    instructions.binding === undefined
      ? JSON.stringify(instructions.text)
      : local(instructions.binding, "Prompt");
  return `${imports.join("\n")}\n\nexport const ${artifact.binding} = defineAgent({${idLine(artifact)}
  runtime: langchain(${model === undefined ? `{ model: ${offlineModel()} }` : ""}),
  input: s.object({ question: s.string().min(1) }),
  output: s.object({ answer: s.string() }),${model === undefined ? "" : modelLines(model)}
  instructions: ${prompt},
  tools: [${tools.map((tool) => JSON.stringify(tool)).join(", ")}],
  limits: { maxSteps: 4, maxToolCalls: 4, timeoutMs: 10_000 },
});

`;
}

/**
 * Renders offline Model as source text without executing user modules.
 * @returns A deterministic FakeToolCallingModel constructor expression for generated offline examples.
 */
function offlineModel(): string {
  return `new FakeToolCallingModel({
    toolCalls: [[{
      name: "relkit_output",
      args: { value: { answer: "Hello from the offline LangChain model." } },
      id: "output-1",
    }]],
  })`;
}

/**
 * Renders the agent's model selection: `connection` names the `providers.ai` entry and `model`
 * the model of `entry:model` (design D24).
 * @param model - The selected `entry` or `entry:model`.
 * @returns The option lines, each after a newline.
 */
function modelLines(model: string): string {
  const [connection, ...rest] = model.split(":");
  const name = rest.join(":");
  return `\n  connection: ${JSON.stringify(connection)},${name === "" ? "" : `\n  model: ${JSON.stringify(name)},`}`;
}
