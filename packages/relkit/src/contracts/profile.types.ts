declare global {
  namespace Relkit {
    /** Generated: the entry names of the application per kind of feature. */
    interface ApplicationConnections {}
  }
}

/** An entry a feature may name with `connection` for one kind, such as `bucket` or `cache`: one
 * the application declares that can serve the feature, or any string when the generated registry
 * carries no names for the kind.
 * @example const connection: ConnectionName<"bucket"> = "uploads";
 */
export type ConnectionName<Kind extends string> = Relkit.ApplicationConnections extends {
  readonly [Key in Kind]: infer Name extends string;
}
  ? [Name] extends [never]
    ? string
    : Name
  : string;

export {};
