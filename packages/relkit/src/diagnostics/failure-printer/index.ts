/** The one printer of failures, with the code catalog bound to it. It imports no Effect module. */

export { failureJson, groupLines, plainLines, terminalLines } from "./catalog-printer.js";
export { isFlagOn, outputForm, printFailure } from "./output-form.js";
export type * from "./failure-printer.types.js";
