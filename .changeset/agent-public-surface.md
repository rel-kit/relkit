---
"relkit": minor
"@relkit/langchain": minor
"@relkit/ai-sdk": minor
---

The public entries of the agent adapters keep only what an application, an adapter or the generated server uses. Each removed export, by entry, with its replacement:

- From `relkit/agent-adapters` (2): No replacement: only `relkit/agents` calls them when `defineAgent` builds a descriptor.

  `agentRuntimeReference`, `isAgentRuntimeAdapter`

- From `@relkit/langchain` (3): Import them from `@relkit/langchain/continuation-validation`.

  `isGraphDescriptor`, `validateGraphResumeInput`, `validateNativeAgentResumeInput`

- From `@relkit/langchain` (167): Import them from `relkit/agents` (`copyAgentLimits` from `relkit/agents/define-agent-limits`, the capture policy from `relkit/agents/capture-policy`), which exports each one under the same name.

  `AGENT_OBSERVABILITY_PROTOCOL`, `AGENT_OBSERVABILITY_VERSION`, `APPROVAL_STATES`, `AcceptControlRequest`, `AcceptRunReceipt`, `AcceptRunRequest`, `AdmitContinuationRequest`, `AgentCapturePolicy`, `AgentCapturePolicyError`, `AgentCaptureRecord`, `AgentChatMapping`, `AgentClientEvent`, `AgentClientEvents`, `AgentClientPolicy`, `AgentClientPolicyError`, `AgentControl`, `AgentEdgeRelationship`, `AgentExecutionEvent`, `AgentExecutionSnapshot`, `AgentObservabilitySink`, `AgentObservation`, `AgentObservedEdge`, `AgentOperation`, `AgentProgressEvent`, `AgentProgressScope`, `AgentRequestScope`, `AgentRuntimeHooks`, `AgentSpanCapture`, `AgentStateLimits`, `AgentStateProvider`, `AgentTelemetry`, `AgentTelemetryLive`, `AgentTelemetryService`, `AgentToolEvent`, `AgentTransitionError`, `AgentWaitingRequest`, `AgentWaitingState`, `AppendJournalRequest`, `ApprovalDeniedError`, `ApprovalEffectError`, `ApprovalMetadata`, `ApprovalOptions`, `ApprovalPolicy`, `ApprovalRecord`, `ApprovalRequiredError`, `ApprovalSideEffect`, `ApprovalState`, `ApprovalStateError`, `ApprovedApproval`, `BrowserMessage`, `BrowserMessagePart`, `ClaimControlRequest`, `ClaimRunRequest`, `CompleteRunRequest`, `CompletionReceipt`, `ContinuationIdentity`, `ContinuationReceipt`, `ContinuationReceiptLookup`, `ControlClaim`, `ControlEffectOutcome`, `ControlLimits`, `ControlPage`, `ControlReceipt`, `ControlReceiptLookup`, `ControlRecord`, `ControlStatus`, `CreateThreadReceipt`, `CreateThreadRequest`, `DeniedApproval`, `ExecutionClaim`, `GENERATED_AGENT_FUNCTION_PREFIX`, `GENERATED_AGENT_FUNCTION_SUFFIX`, `GeneratedAgentExecutor`, `GeneratedAgentFunction`, `GeneratedAgentFunctionMarker`, `GeneratedAgentFunctionUnboundError`, `InterruptOwnedRunRequest`, `InterruptionReceipt`, `JournalCheckpoint`, `JournalPage`, `JournalReceipt`, `JournalRecord`, `ListThreadsRequest`, `LoadThreadRequest`, `LookupContinuationReceiptRequest`, `LookupControlReceiptRequest`, `LookupRunReceiptRequest`, `MarkControlEffectStartedRequest`, `ModelProviderConfiguration`, `ModelSelectionEffectError`, `ModelSelectionError`, `ModelSelectionErrorCode`, `PendingApproval`, `ReadControlsRequest`, `ReadJournalRequest`, `ReadSnapshotHistoryRequest`, `RecoverAbandonedControlRequest`, `RenewControlClaimRequest`, `RenewRunClaimRequest`, `ResolvedModelSelection`, `RunOwner`, `RunReceiptLookup`, `RunStatus`, `SettleControlRequest`, `SnapshotHistoryPage`, `StoredApproval`, `StoredRun`, `StoredRunRouting`, `StoredThread`, `SuspendRunRequest`, `SuspensionReceipt`, `ThreadAction`, `ThreadList`, `ThreadListItem`, `ThreadSnapshot`, `ThreadStatus`, `ThreadTransition`, `ToolPartState`, `WaitForControlsRequest`, `WaitForJournalRequest`, `agentClientEvents`, `agentClientEventsEffect`, `approveApproval`, `approveApprovalEffect`, `assertApprovalGranted`, `assertApprovalGrantedEffect`, `captureAgentContent`, `captureAgentContentEffect`, `clientPolicyCount`, `clientPolicyFailures`, `copyAgentChat`, `copyAgentChatEffect`, `copyAgentClientPolicy`, `copyAgentClientPolicyEffect`, `copyAgentControls`, `copyAgentControlsEffect`, `copyAgentLimits`, `copyAgentLimitsEffect`, `createAgentCapturePolicy`, `createAgentCapturePolicyEffect`, `createAgentSpanCapture`, `createAgentSpanCaptureEffect`, `createApproval`, `createApprovalEffect`, `createGeneratedAgentFunction`, `createGeneratedAgentFunctionEffect`, `decideThreadTransition`, `decideThreadTransitionEffect`, `denyApproval`, `denyApprovalEffect`, `emitAgentEdge`, `emitAgentEdgeEffect`, `generatedAgentFunctionId`, `generatedAgentFunctionIdEffect`, `isApprovalRecord`, `isApprovalRecordEffect`, `isGeneratedAgentFunction`, `isGeneratedAgentFunctionEffect`, `normalizeModelSelector`, `normalizeModelSelectorEffect`, `observeAgent`, `parseModelProviderConfiguration`, `parseModelProviderConfigurationEffect`, `requiresApproval`, `requiresApprovalEffect`, `resolveModelSelector`, `resolveModelSelectorEffect`

- From `@relkit/langchain` (5): Import them from `@relkit/langchain/runtime`.

  `assertAgentRuntimeDependencies`, `invokeAgentFunction`, `langchainAgentRuntime`, `releaseAgentPersistence`, `runtimeIntegration`

- From `@relkit/langchain` (61): No replacement: these are internal. Use the Promise APIs that stay in `@relkit/langchain` (`defineGraph`, `defineGraphNode`, `defineCheckpointerDb`, `defineMemoryDb`, `invokeAgent`, `createAgentRuntime`, `isGraphInterruptedError`); a graph workflow runs through the generated server or `relkit/agents`.

  `AgentExecution`, `AgentExecutionLive`, `AgentExecutionService`, `AgentInvocationFailure`, `AgentPersistenceDeclaration`, `GraphInvocationFailure`, `GraphInvocationIdentity`, `GraphInvocationIdentityLive`, `GraphRuntimeOptions`, `GraphWaitingResponseError`, `GraphWorkflow`, `GraphWorkflowEdge`, `GraphWorkflowNode`, `ResolvedGraphPersistence`, `assertAgentDescriptor`, `assertGraphDestination`, `assertGraphDestinationEffect`, `assertGraphNodeDestinations`, `assertPersistenceProtocol`, `assertPersistenceProtocolEffect`, `createAgentRuntimeEffect`, `createGraphEdgeBuilder`, `createGraphEdgeBuilderEffect`, `createSubgraphNode`, `createSubgraphNodeEffect`, `defineCheckpointerDbEffect`, `defineGraphEffect`, `defineGraphNodeEffect`, `defineMemoryDbEffect`, `graphExecution`, `graphExecutionEffect`, `graphWaitingResponse`, `graphWaitingResponseEffect`, `graphWorkflow`, `graphWorkflowEffect`, `graphWorkflowRequiresPersistence`, `graphWorkflowRequiresPersistenceEffect`, `invokeAgentEffect`, `invokeGraph`, `invokeGraphEffect`, `isAgentDescriptor`, `isGraphDescriptorEffect`, `isGraphInterruptedErrorEffect`, `isGraphNodeDescriptor`, `isGraphNodeDescriptorEffect`, `isPersistenceResource`, `isPersistenceResourceEffect`, `isSubgraphNode`, `isSubgraphNodeEffect`, `publicWaitingRequests`, `publicWaitingRequestsEffect`, `releaseAgentPersistenceEffect`, `resolveAgentPersistence`, `resolveAgentPersistenceEffect`, `resolveGraphPersistence`, `resolveGraphPersistenceEffect`, `runGraphNodeHandlerEffect`, `subgraphForNode`, `subgraphForNodeEffect`, `validateGraphRoute`, `validateGraphRouteEffect`

- From `@relkit/langchain` (1): Use `invokeAgent` from `@relkit/langchain`.

  `runAgent`

- From `@relkit/langchain/runtime` (3): Import them from `@relkit/langchain`.

  `AgentRuntimeError`, `createAgentRuntime`, `invokeAgent`

- From `@relkit/langchain/runtime` (1): Import them from `relkit/agents` (`copyAgentLimits` from `relkit/agents/define-agent-limits`, the capture policy from `relkit/agents/capture-policy`), which exports each one under the same name.

  `createGeneratedAgentFunction`

- From `@relkit/langchain/runtime` (3): No replacement: these are internal. Use the Promise APIs that stay in `@relkit/langchain` (`defineGraph`, `defineGraphNode`, `defineCheckpointerDb`, `defineMemoryDb`, `invokeAgent`, `createAgentRuntime`, `isGraphInterruptedError`); a graph workflow runs through the generated server or `relkit/agents`.

  `AgentInvocationFailure`, `createAgentRuntimeEffect`, `invokeAgentEffect`

- From `@relkit/langchain/runtime` (1): Use `invokeAgent` from `@relkit/langchain`.

  `runAgent`

- From `@relkit/ai-sdk/runtime` (1): Import them from `relkit/agents` (`copyAgentLimits` from `relkit/agents/define-agent-limits`, the capture policy from `relkit/agents/capture-policy`), which exports each one under the same name.

  `createGeneratedAgentFunction`

- From `@relkit/ai-sdk/runtime` and `@relkit/langchain/runtime`, `createGeneratedAgentFunction` also leaves as listed above; the generated server imports it from `relkit/agents`.

What stays: `@relkit/langchain` exports the adapter value `langchain()` with its native option types, model profiles (`langchainModel`), graph and persistence authoring, `GraphInterruptedError` and the direct invocation API; `./runtime` keeps what the generated server and the conformance suite call; `./testing` is unchanged. `@relkit/ai-sdk` is unchanged. These entries were Labs, so no `relkit migrate` rule is provided: each change is an import from another module.
