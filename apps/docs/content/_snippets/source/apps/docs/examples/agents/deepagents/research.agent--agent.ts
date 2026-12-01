export default defineAgent({
  id: "support.research",
  runtime: langchain({
    subagents: [inventory],
    skills: ["/skills/"],
    memory: ["/AGENTS.md"],
    backend: workspace,
    checkpointer: checkpoints,
    store: memory,
    interruptOn: { task: { allowedDecisions: ["approve", "reject"] } },
  }),
  model: "default",
  input: question,
  output: answer,
  instructions: "Delegate stock checks to the inventory agent. Keep what you learn in /AGENTS.md.",
  tools: [],

  stateProfile: "default",
  client: { public: true },
  chat: { input: "message", output: "answer" },
  controls: ["stop"],

  limits: { maxSteps: 10, maxToolCalls: 6, timeoutMs: 60_000 },
});
