/** One of the two streams of a process. */
export type OutputChannel = "stdout" | "stderr";

/** The last bytes of both streams, in the order they arrived, under one limit. */
export interface RetainedOutput {
  readonly limit: number;
  size: number;
  /** Set once older bytes were dropped, or a stream could not be read to its end. */
  truncated: boolean;
  readonly parts: { readonly channel: OutputChannel; readonly bytes: Uint8Array }[];
}
