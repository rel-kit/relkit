// One scripted model answers for the agent and the subagent, which inherits the agent's model.
const model = createTestModel({
  script: [
    {
      type: "tool-call",
      callId: "delegate-1",
      toolId: "task",
      input: { description: "Is order o1 in stock?", subagent_type: "inventory" },
    },
    { type: "final", output: { answer: "Order o1 is in stock." } },
    {
      type: "tool-call",
      callId: "skill-1",
      toolId: "write_file",
      input: { file_path: "/skills/refunds/SKILL.md", content: skill },
    },
    {
      type: "tool-call",
      callId: "memory-1",
      toolId: "write_file",
      input: { file_path: "/AGENTS.md", content: "Customer 42 prefers email." },
    },
    { type: "final", output: { answer: "Order o1 is in stock." } },
    {
      type: "tool-call",
      callId: "recall-1",
      toolId: "read_file",
      input: { file_path: "/AGENTS.md" },
    },
    { type: "final", output: { answer: "I will email you." } },
  ],
});
// Every model profile resolves to the scripted model; nothing leaves the process.
const modelRegistry = {
  resolveModel: () => ({ id: model.modelId, model: model.languageModel }),
};
