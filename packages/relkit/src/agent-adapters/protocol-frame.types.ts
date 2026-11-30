import type { JournalRecord } from "../agents/index.js";

/** One frame of a run's stream as the server journals it; AG-UI events are encoded from it. */
export type AgentProtocolFrame =
  | { readonly kind: "run-started"; readonly threadId: string; readonly runId: string }
  | { readonly kind: "state"; readonly value: unknown }
  | { readonly kind: "text-start"; readonly messageId: string }
  | { readonly kind: "text-delta"; readonly messageId: string; readonly delta: string }
  | { readonly kind: "text-end"; readonly messageId: string }
  | ({
      readonly kind: "progress";
      readonly partId: string;
      readonly value: unknown;
    } & import("../agents/index.js").AgentProgressScope)
  | { readonly kind: "approval"; readonly approvalId: string; readonly value: unknown }
  | {
      readonly kind: "event";
      readonly event: JournalRecord["kind"] | "execution" | "execution-snapshot" | "observation";
      readonly value: unknown;
      readonly eventId?: string;
      readonly recordId?: string;
      readonly runId?: string;
      readonly createdAt?: string;
    }
  | {
      readonly kind: "tool";
      readonly toolCallId: string;
      readonly toolId: string;
      readonly state: import("../agents/index.js").ToolPartState;
      readonly value?: unknown;
      readonly inputStarted?: boolean;
      readonly inputDelta?: string;
    }
  | {
      readonly kind: "terminal";
      readonly threadId: string;
      readonly runId: string;
      readonly status: string;
      readonly text?: string;
      /** Structured output of a run that did not end in text; it takes the place of `text`. */
      readonly output?: unknown;
      readonly code?: string;
      readonly message?: string;
      readonly approvals?: readonly unknown[];
    };
