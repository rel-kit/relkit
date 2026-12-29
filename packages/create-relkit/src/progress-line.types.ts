/** The progress line a command shows while it works. */
export interface ProgressLine {
  /** Shows the line; a second call does nothing. */
  readonly start: (message: string) => void;
  /** Replaces its text. */
  readonly message: (message: string) => void;
  /** Ends it as done. */
  readonly stop: (message: string) => void;
  /** Ends it as failed. */
  readonly error: (message: string) => void;
  /** Ends it and leaves no text behind. */
  readonly clear: () => void;
}
