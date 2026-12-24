/** Checks the options of `defineNotification` that hold one plain value, each error naming its option. */

/**
 * Checks an option that is on or off.
 * @param name - The option, such as `broadcast`.
 * @param value - Its authored value.
 * @throws TypeError when the value is set and not a boolean.
 * @example assertBoolean("broadcast", true);
 */
export function assertBoolean(name: string, value: unknown): void {
  if (value !== undefined && typeof value !== "boolean")
    throw new TypeError(`defineNotification ${name} must be true or false.`);
}

/**
 * Checks an option that is one of a few words.
 * @param name - The option, such as `urgency`.
 * @param value - Its authored value.
 * @param choices - Every word it takes.
 * @throws TypeError listing the words when the value is set and not one of them.
 * @example assertChoice("urgency", "passive", ["passive", "active"]);
 */
export function assertChoice(name: string, value: unknown, choices: readonly string[]): void {
  if (value !== undefined && !(choices as readonly unknown[]).includes(value))
    throw new TypeError(
      `defineNotification ${name} must be ${choices.map((choice) => `"${choice}"`).join(" or ")}.`,
    );
}

/**
 * Copies the names of the input fields to hide.
 * @param value - The authored `sensitiveFields`.
 * @returns The names, trimmed, or undefined when there are none to read.
 * @throws TypeError when it is not a list of distinct, non-empty names.
 * @example copySensitiveFields(["address"]);
 */
export function copySensitiveFields(value: unknown): readonly string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value))
    throw new TypeError("defineNotification sensitiveFields must be a list of input fields.");
  const fields = value.map((field: unknown) => {
    if (typeof field !== "string" || field.trim() === "")
      throw new TypeError("defineNotification sensitiveFields must be non-empty names.");
    return field.trim();
  });
  if (new Set(fields).size !== fields.length)
    throw new TypeError("defineNotification sensitiveFields must name each field once.");
  return fields;
}
