/**
 * Exposes the framework-owned descriptor identity and application context wiring
 * needed by emitted hosts, including selected dependency preflight. Re-exports
 * preserve identity while resolving framework dependencies from their owning app.
 */
export { bindDescriptorIdentity } from "../invocation/index.js";
// The context resolver and its constant runner were exported only by the `relkit` root before it
// became a curated list.
export * from "./context-resolver.js";
export { AppConstantRunner, AppConstantRunnerLive } from "./context-resolution-service.js";
export {
  checkRuntimeIntegrations,
  loadRuntimeIntegration,
} from "../provider/dependency-runtime.js";
// Development reload: `relkit dev` swaps a running server's handlers, constants and prompts through these.
export { createHandlerTable } from "./dev-handler-table.js";
export type { HandlerGeneration, HandlerTable, SwappableManifest } from "./dev-handler-table.js";
export { installDevelopmentReload } from "./dev-reload.js";
export type {
  DevelopmentReloadOptions,
  DevelopmentReloadReply,
  DevelopmentReloadRequest,
} from "./dev-reload.js";
export { createModuleReloader } from "./dev-module-reload.js";
export type { ModuleReloader } from "./dev-module-reload.js";
// Realtime: emitted servers and `@relkit/testing` install the dispatcher behind `context.channels`.
export {
  createProviderRealtimeDispatcher,
  runWithRealtimeDispatcher,
  setActiveRealtimeDispatcher,
} from "../realtime/internal.js";
export { createHoldingDispatcher } from "../realtime/held-channel.js";
export type {
  ProviderRealtimeDispatcherOptions,
  RealtimeDispatcher,
} from "../realtime/internal.js";
