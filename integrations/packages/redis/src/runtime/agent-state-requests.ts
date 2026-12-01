/** What a provider request on layout version 2 names: its entries, its counts and their limits. */
import type { AgentRequestScope } from "relkit/contracts";
import {
  agentOperationStorageKey,
  agentScopeKey,
  agentThreadStorageKey,
} from "relkit/providers-local";
import { ownerActiveField, ownerThreadsField, RECEIPT_KINDS } from "./agent-state-layout.js";
import type { EntryRef } from "./agent-state-call.js";

/**
 * The entries a request names: its thread, and the receipts of its operation in every index.
 * @param request - Provider request. @returns Entries to load first.
 */
export function entriesOf(request: unknown): EntryRef[] {
  if (request === null || typeof request !== "object") return [];
  const value = request as Partial<AgentRequestScope> & {
    readonly threadId?: unknown;
    readonly operationId?: unknown;
  };
  if (typeof value.applicationId !== "string") return [];
  const scope = value as AgentRequestScope;
  const entries: EntryRef[] = [];
  if (typeof value.threadId === "string" && value.threadId.trim().length > 0)
    entries.push({ kind: "threads", key: agentThreadStorageKey(scope, value.threadId) });
  if (typeof value.operationId === "string")
    for (const kind of RECEIPT_KINDS)
      entries.push({ kind, key: agentOperationStorageKey(scope, value.operationId) });
  return entries;
}

/**
 * The fields of `counts` a call loads first: the application's totals and the request principal's.
 * @param request - Provider request. @returns Field names.
 */
export function fieldsOf(request: unknown): Set<string> {
  const fields = new Set(["active", "pending", "bytes"]);
  if (request === null || typeof request !== "object") return fields;
  const value = request as Partial<AgentRequestScope>;
  if (typeof value.applicationId !== "string") return fields;
  const scope = agentScopeKey(value as AgentRequestScope);
  fields.add(ownerActiveField(scope));
  fields.add(ownerThreadsField(scope));
  return fields;
}

/**
 * The limits a request carries for the counts its admission checks read.
 * @param request - Provider request. @returns Limits by field of `counts`.
 */
export function boundsOf(request: unknown): Map<string, number> {
  const bounds = new Map<string, number>();
  if (request === null || typeof request !== "object") return bounds;
  const value = request as Partial<AgentRequestScope> & { readonly limits?: unknown };
  if (typeof value.applicationId !== "string" || value.limits === null) return bounds;
  if (typeof value.limits !== "object") return bounds;
  const limits = value.limits as Readonly<Record<string, unknown>>;
  const scope = agentScopeKey(value as AgentRequestScope);
  const set = (field: string, limit: unknown) => {
    if (typeof limit === "number" && Number.isFinite(limit)) bounds.set(field, limit);
  };
  set("active", limits.maxActiveRunsPerApplication);
  set("pending", limits.maxQueuedPerApplication);
  set(ownerActiveField(scope), limits.maxActiveRunsPerPrincipal);
  set(ownerThreadsField(scope), limits.maxThreadsPerPrincipal);
  return bounds;
}
