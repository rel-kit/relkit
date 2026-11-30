---
"relkit": minor
"@relkit/testing": patch
"@relkit/redis": patch
"@relkit/cloudflare": patch
"@relkit/cli": patch
"@relkit/app": patch
---

`relkit/realtime` now exports only what an application uses: `defineChannel`, `createOperationId`, `ChannelValidationError` and the types of channel declarations, publication confirmations, checkpoints and presence. The realtime provider contract has its own entry, `relkit/realtime/provider`, as the jobs adapter contract has `relkit/jobs/adapter`.

These Labs exports moved or are no longer exported:

- Provider types (`RealtimeProvider`, `RealtimeLimits`, `RealtimeScope`, `ChannelEventRecord`, `ChannelEventPage`, `AppendChannelEvent`, `LookupAppendReceipt`, `AppendReceiptLookup`, `ReadChannelEvents`, `WaitForChannelEvents`, `PresenceLeaseRequest`, `ReadPresenceRequest`, `AcquirePresenceLease`, `RenewPresenceLease`, `ReleasePresenceLease`): import them from `relkit/realtime/provider`.
- `defineChannelEffect`: import it from `relkit/effect`.
- `parseOperationId` and `OperationIdError`: import them from `relkit/realtime/operation-id`.
- `createProviderRealtimeDispatcher`, `setActiveRealtimeDispatcher`, `runWithRealtimeDispatcher`, `RealtimeDispatcher` and `ProviderRealtimeDispatcherOptions` are used only by RelKit's generated server and `@relkit/testing`, which import them from `relkit/host`; an application publishes through `context.channels.<name>`.
- Nothing replaces `currentRealtimeDispatcher`, `currentRealtimeDispatcherEffect`, `setActiveRealtimeDispatcherEffect`, `runWithRealtimeDispatcherEffect`, `RealtimeDispatcherService`, `RealtimeDispatcherLive`, `RealtimeProviderSource`, `RealtimeProviderSourceService`, `providerSourceLayer`, `limitsForEffect`, `triggerProviderEffect`, `readProviderPresenceEffect`, `createProviderRealtimeDispatcherEffect`, `RealtimeTelemetry`, `RealtimeTelemetryLive`, `RealtimeTelemetryService`, `RealtimeOperation`, `observeRealtime`, `triggerChannelEffect`, `getChannelPresenceEffect`, `isChannelDescriptor`, `isChannelDescriptorEffect`, `ChannelDescriptorAny`, `ChannelDescriptorData`, `ChannelClientFor`, `ChannelClients`, `ChannelGrant`, `RealtimeDispatcherError`, `RealtimeActionError`, `RealtimeProviderError`, `OperationIdFailure`, `operationIdTimestamp`, `createOperationIdEffect`, `parseOperationIdEffect`, `operationIdTimestampEffect`, `OperationIdEntropy` and `OperationIdEntropyLive`. Publish with `context.channels.<name>.trigger()`, read presence with `.getPresence()`, and check an operation ID with `parseOperationId`.

`relkit/realtime/operation-id` exports `createOperationId`, `parseOperationId` and `OperationIdError`.

The deprecated `@relkit/app/realtime` re-exports `relkit/realtime`, so it loses the same names; the replacements above apply to it too.
