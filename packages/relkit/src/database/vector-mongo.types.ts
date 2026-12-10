/** The search index type of MongoDB vector search, shared with `@relkit/mongodb`'s migrations. */

/** The search index of one vector index, as `createSearchIndex` takes it. */
export interface MongoSearchIndex {
  /** The collection. */
  readonly collection: string;
  /** The index name: `<collection>_<field>_vector`. */
  readonly name: string;
  readonly type: "vectorSearch";
  readonly definition: {
    readonly fields: readonly Readonly<Record<string, string | number>>[];
  };
}
