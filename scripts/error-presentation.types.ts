/** One way of printing or raising a failure that goes around the printer. */
export type PresentationRule =
  | "advice-line"
  | "code-in-message"
  | "terminal-write"
  | "uncoded-log"
  | "empty-catch"
  | "lost-cause";

/** A place in source that breaks a rule. */
export interface PresentationSite {
  readonly file: string;
  readonly line: number;
  readonly rule: PresentationRule;
}

/** Sites of one file and rule that are accepted, with why. */
export interface AllowedSites {
  readonly file: string;
  readonly rule: PresentationRule;
  readonly count: number;
  readonly reason: string;
}

/** A file whose number of sites differs from what the allow-list says. */
export interface PresentationDrift {
  readonly file: string;
  readonly rule: PresentationRule;
  readonly allowed: number;
  readonly found: number;
  readonly lines: readonly number[];
}
