/** Pure terminal rendering policy, independent of process/session ownership. */
export interface DevLogFormatOptions {
  readonly verbose?: boolean;
  readonly color?: boolean;
  readonly columns?: number;
  /** Whether a person reads the log in a terminal; a redirected log gets the form of scripts. */
  readonly interactive?: boolean;
  /** Reads a file of the project, for the lines around a location. */
  readonly source?: (file: string) => string | undefined;
}
