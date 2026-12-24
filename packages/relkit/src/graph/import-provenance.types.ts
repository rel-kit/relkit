/** Where a graph node of an imported service comes from (design D8, Labs). */
/**
 * Where a node of an imported service comes from (Labs).
 * @example function inspect(value: GraphImportProvenance): void { console.log(value.package); }
 * @experimental
 */
export type GraphImportProvenance = {
  /** The npm package, such as `@acme/moyasar`. */
  readonly package: string;
  /** Its version. */
  readonly version: string;
  /** The exported service, such as `moyasar`. */
  readonly export: string;
  /** The node's name in the package, such as `moyasar.charge`. */
  readonly packageName: string;
  /** Set for a member of a service RelKit ships, which comes from no installed package. */
  readonly builtIn?: true;
};
