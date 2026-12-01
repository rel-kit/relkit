import type { AgentProtocolFrame } from "../agent-adapters/protocol-frame.types.js";
import type { AgentObservation, JournalCheckpoint } from "../agents/index.js";

export type { AgentProtocolFrame } from "../agent-adapters/protocol-frame.types.js";

/** Contract for agent protocol emission used by agent protocol stream. */
export interface AgentProtocolEmission {
  readonly frame: AgentProtocolFrame;
  readonly checkpoint?: JournalCheckpoint;
  readonly observation?: AgentObservation;
}
