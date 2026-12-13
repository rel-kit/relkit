/**
 * Binds every email of an application to what sends it, from the compiled graph: the entry the
 * email selects (its `connection`, else `default` when it serves email, else the only email entry),
 * that entry's adapter, capabilities and provider, and the template's loader. `relkit dev` routes
 * every email to the local outbox, standing in for the selected entry and holding to what its
 * adapter declares, unless it runs with `--send-emails`; with no email entry the outbox serves
 * every operation. The entry's provider is resolved on the first call, so the outbox never needs
 * the entry's variables.
 */
import type { EmailBinding, EmailTemplateLoader } from "./client.types.js";
import type { EmailCapabilities, EmailProvider } from "./provider.types.js";
import { createLocalEmailOutbox, type LocalEmailOutbox } from "../providers-local/emails/outbox.js";

/**
 * What the server knows when it binds the emails.
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailServerOptions {
  /** The compiled application graph; its `email` and email `provider` nodes are read. */
  readonly graph: { readonly nodes: readonly unknown[] };
  /** The template loader of each email, by email id, from the runtime manifest. */
  readonly templates: Readonly<Record<string, EmailTemplateLoader>>;
  /** Resolves the provider of an entry; called on an email's first call through that entry. */
  readonly resolveProvider: (entry: string) => unknown;
  /** True when every email goes to the local outbox: `relkit dev` without `--send-emails`. */
  readonly useOutbox: boolean;
  /** The value of `EMAIL_FROM`. */
  readonly emailFrom?: string;
  /** Where the outbox keeps its emails, such as `.relkit/state/emails`; in memory when left out. */
  readonly outboxRoot?: string;
  /** Prints one line, such as the outbox's line about a missing sender. */
  readonly notice?: (line: string) => void;
}

/**
 * The bindings by email id, and the outbox when any email uses it.
 * @experimental Emails are Labs and can change in any release.
 */
export interface EmailServerBindings {
  readonly bindings: Readonly<Record<string, EmailBinding>>;
  readonly outbox: LocalEmailOutbox | undefined;
}

interface EntryFacts {
  readonly key: string;
  readonly adapter: string;
  readonly capabilities: EmailCapabilities;
  readonly from?: string;
  readonly timeoutMs?: number;
}

/**
 * Binds the emails of an application.
 * @param options - The graph, the template loaders, the provider resolver and the routing.
 * @returns A binding for every email that has a template loader, and the outbox if one is used.
 * @example const { bindings } = createEmailBindings({ graph, templates, resolveProvider, useOutbox: true });
 * @experimental Emails are Labs and can change in any release.
 */
export function createEmailBindings(options: EmailServerOptions): EmailServerBindings {
  const entries = emailEntries(options.graph.nodes);
  let outbox: LocalEmailOutbox | undefined;
  const useOutbox = () =>
    (outbox ??= createLocalEmailOutbox(
      options.outboxRoot === undefined ? {} : { root: options.outboxRoot },
    ));
  const bindings: Record<string, EmailBinding> = {};
  for (const node of options.graph.nodes) {
    const email = record(node);
    if (email?.kind !== "email" || typeof email.id !== "string") continue;
    const loadTemplate = options.templates[email.id];
    if (loadTemplate === undefined) continue;
    const entry = selectEntry(
      entries,
      typeof email.profile === "string" ? email.profile : undefined,
    );
    const outboxed = entry === undefined || options.useOutbox;
    bindings[email.id] = Object.freeze({
      ...(entry === undefined ? {} : { entry: entry.key }),
      adapter: entry?.adapter ?? "local-outbox",
      capabilities: entry?.capabilities ?? "all",
      provider: outboxed
        ? useOutbox().provider(email.id, entry?.key)
        : lazyProvider(entry.key, options.resolveProvider),
      outbox: outboxed,
      loadTemplate,
      ...(entry?.from === undefined || outboxed ? {} : { adapterFrom: entry.from }),
      ...(options.emailFrom === undefined ? {} : { emailFrom: options.emailFrom }),
      ...(entry?.timeoutMs === undefined ? {} : { timeoutMs: entry.timeoutMs }),
      ...(options.notice === undefined ? {} : { notice: options.notice }),
    });
  }
  return Object.freeze({ bindings: Object.freeze(bindings), outbox });
}

/**
 * The email entries of `providers`, from their graph nodes.
 * @param nodes - Graph nodes.
 * @returns The entries by key.
 */
export function emailEntries(nodes: readonly unknown[]): ReadonlyMap<string, EntryFacts> {
  const entries = new Map<string, EntryFacts>();
  for (const node of nodes) {
    const provider = record(node);
    if (provider?.kind !== "provider" || provider.capability !== "email") continue;
    if (typeof provider.profile !== "string") continue;
    const adapter = record(provider.adapter);
    const behavior = record(adapter?.behavior);
    const connection = record(adapter?.connection);
    entries.set(provider.profile, {
      key: provider.profile,
      adapter: typeof adapter?.adapterId === "string" ? adapter.adapterId : "email",
      capabilities: (record(behavior?.capabilities) ?? {}) as EmailCapabilities,
      ...(typeof connection?.from === "string" ? { from: connection.from } : {}),
      ...(typeof connection?.timeout === "number" ? { timeoutMs: connection.timeout } : {}),
    });
  }
  return entries;
}

/**
 * The entry an email selects: the one it names, else `default`, else the only email entry.
 * @param entries - The email entries by key.
 * @param named - The entry the email names with `connection`.
 * @returns The entry, or undefined when none is selected.
 */
export function selectEntry(
  entries: ReadonlyMap<string, EntryFacts>,
  named: string | undefined,
): EntryFacts | undefined {
  if (named !== undefined) return entries.get(named);
  const only = entries.size === 1 ? [...entries.values()][0] : undefined;
  return entries.get("default") ?? only;
}

function lazyProvider(entry: string, resolve: (entry: string) => unknown): EmailProvider<unknown> {
  const current = (): EmailProvider<unknown> => {
    const provider = resolve(entry) as EmailProvider<unknown> | undefined;
    if (provider === undefined || typeof provider.send !== "function")
      throw new TypeError(`The provider of providers.${entry} does not send email.`);
    return provider;
  };
  return Object.freeze({
    send: (message, context) => current().send(message, context),
    sendBatch: (messages, context) =>
      call(current().sendBatch, current(), "sendBatch")(messages, context),
    get: (id, context) => call(current().get, current(), "get")(id, context),
    update: (id, change, context) =>
      call(current().update, current(), "update")(id, change, context),
    cancel: (id, context) => call(current().cancel, current(), "cancel")(id, context),
  } satisfies EmailProvider<unknown>);
}

function call<F extends (...args: never[]) => unknown>(
  method: F | undefined,
  self: unknown,
  name: string,
): F {
  if (method === undefined)
    throw new TypeError(`The email adapter declares ${name} and does not implement it.`);
  return method.bind(self) as F;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : undefined;
}
