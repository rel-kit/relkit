declare global {
  namespace Relkit {
    /** Generated: the entry names of the application per kind of feature. */
    interface ApplicationConnections {}
    /** Generated (Labs): the driver of each database entry, such as `{ main: "postgres" }`. */
    interface DatabaseDrivers {}
    /** Generated (Labs): the imported services, by folder name, each with its export's type. */
    interface ImportedServices {}
    /** Generated (Labs): each import's folder, with the package and export it mounts. */
    interface ImportedFolders {}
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
    : // The names spelled out, so that a type error lists them.
      { readonly [Entry in Name]: Entry }[Name]
  : string;

export {};
