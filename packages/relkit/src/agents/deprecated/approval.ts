/**
 * The deprecated entry point `relkit/agents/approval`. It re-exports, from `relkit/agents/adapter`, the
 * same values and types it published before, so code written against it keeps working; import
 * them from `relkit/agents/adapter` instead. An application's import of this path is reported as
 * `RELKIT_DEPRECATED_AGENT_SUBPATHS`, and `relkit migrate` rewrites it (rule `agents-adapter-import`).
 */
export {
  /** @deprecated Import from `relkit/agents/adapter`. */
  APPROVAL_STATES,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalDeniedError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalEffectError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalRequiredError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalStateError,
  /** @deprecated Import from `relkit/agents/adapter`. */
  approveApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  approveApprovalEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  assertApprovalGranted,
  /** @deprecated Import from `relkit/agents/adapter`. */
  assertApprovalGrantedEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  createApprovalEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  denyApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  denyApprovalEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isApprovalRecord,
  /** @deprecated Import from `relkit/agents/adapter`. */
  isApprovalRecordEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  requiresApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  requiresApprovalEffect,
} from "../adapter.js";
export type {
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalMetadata,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalOptions,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalPolicy,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalRecord,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalSideEffect,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovalState,
  /** @deprecated Import from `relkit/agents/adapter`. */
  ApprovedApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  DeniedApproval,
  /** @deprecated Import from `relkit/agents/adapter`. */
  PendingApproval,
} from "../adapter.js";
