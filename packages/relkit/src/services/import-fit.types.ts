/**
 * The rule the option types of `importService` share (design D10 and D18, Labs): a key is required
 * with a message when nothing can serve it, optional when one name can, and required to choose
 * among several.
 */

/** Whether a string type is a union of more than one name. */
type IsUnion<Name, All = Name> = Name extends unknown
  ? [All] extends [Name]
    ? false
    : true
  : never;

/**
 * The rule of design D10 for one key: required with the message when no name fits, optional with
 * one name or with `default` among several, required with several.
 * @typeParam Name - The names that fit.
 * @typeParam Message - What the key shows when none fits.
 * @typeParam Default - The name that is chosen among several without the key; `never` for none, as
 *   for the folders of a sibling, where no folder is chosen by its name.
 * @experimental
 */
export type Fit<Name extends string, Message extends string, Default extends string = "default"> = [
  Name,
] extends [never]
  ? { readonly required: true; readonly value: Message }
  : true extends IsUnion<Name>
    ? [Default] extends [never]
      ? { readonly required: true; readonly value: Name }
      : [Default] extends [Name]
        ? { readonly required: false; readonly value: Name }
        : { readonly required: true; readonly value: Name }
    : { readonly required: false; readonly value: Name };
