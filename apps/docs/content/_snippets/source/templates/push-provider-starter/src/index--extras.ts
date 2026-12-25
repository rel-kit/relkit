export interface StarterPushFields {
  /** The sound the device plays. */
  readonly sound?: string;
}

/** An audience the provider has itself, for `to: { provider: { topic: "news" } }`. */
export interface StarterPushAudience {
  readonly topic: string;
}
