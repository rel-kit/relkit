import type { ProviderBindingNode } from "relkit/graph";

/** Validated provider adapter, source, connection, and named-value metadata. */
export type BindingProjection = Omit<ProviderBindingNode, "kind" | "id" | "source">;
