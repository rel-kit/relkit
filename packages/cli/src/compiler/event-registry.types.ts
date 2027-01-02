/** Root and output locations used by generated event type imports. */
export interface EventRegistryGenerationOptions {
  readonly projectRoot: string;
  readonly generatedDirectory?: string;
  /** Stored IDs by source binding; an event without one keeps the ID it was evaluated with. */
  readonly identities?: ReadonlyMap<string, string>;
}
