/** Complete logical bundle relationships and supported standalone additions retained from the native acceptance matrix. */
export const bundleEdges = [
  { from: "billing", kind: "exposes-function", to: "billing.example", member: "example", order: 0 },
  {
    from: "billing",
    kind: "exposes-event",
    to: "billing.exampleCompleted",
    member: "exampleCompleted",
    order: 0,
  },
  { from: "billing.example", kind: "declares-error", to: "billing.exampleFailed" },
  { from: "billing.example", kind: "publishes-event", to: "billing.exampleCompleted" },
  {
    from: "billing",
    kind: "exposes-task",
    to: "task.billing.example",
    member: "example",
    order: 0,
  },
  {
    from: "billing",
    kind: "exposes-job",
    to: "job.billing.billingExample",
    member: "billingExample",
    order: 0,
  },
  {
    from: "job.billing.billingExample",
    kind: "targets-task",
    to: "task.billing.example",
    role: "primary",
  },
  { from: "billing.exampleAssistant", kind: "uses-tool", to: "billing.runExample" },
];

export const standaloneRequests = [
  ["service", "Billing"],
  ["error", "Issue", "--service", "hello"],
  ["event", "Updated", "--service", "hello"],
  ["function", "Work", "--service", "hello"],
  ["event-function", "On Updated", "--service", "hello", "--event", "hello.updated"],
  ["task", "Work", "--service", "hello"],
  ["job", "Work", "--service", "hello", "--target", "hello.work"],
  ["cache", "State", "--service", "hello"],
  ["bucket", "Files", "--service", "hello"],
  ["tool", "Run Work", "--service", "hello", "--target", "hello.work"],
  ["tool", "Look Up Order", "--service", "hello", "--create-function", "Find Order"],
  ["tool", "Look Up Order", "--create-service", "Toolbox", "--create-function", "Find Order"],
  ["prompt", "Policy", "--service", "hello", "--text", "Be concise."],
  ["agent", "Worker", "--service", "hello", "--tool", "hello.run-work", "--prompt", "hello.policy"],
  ["constants", "Limits", "--service", "hello"],
  ["route", "/work/:value", "--mode", "service-route", "--service", "hello", "--map", "GET=work"],
  ["middleware", "Request Log", "--path", "/work/*"],
  ["transform", "Trim Input"],
  // The job above adds a `database: { default: postgres() }` entry, which the service reuses.
  ["database", "--driver", "postgres"],
  ["auth", "--database-dialect", "sqlite"],
] as const;
