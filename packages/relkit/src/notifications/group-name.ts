/** What a group may be called (design D23): the characters an FCM topic may hold. A name can be a part
 * of the path of an adapter's call, where `fetch` resolves `.` and `..` to another resource. */

const GROUP_NAME = /^(?!\.{1,2}$)[a-zA-Z0-9\-_.~]{1,100}$/u;

/**
 * Checks the name of a group.
 * @param name - What a handler gave.
 * @returns What is wrong, without the name; undefined for one a provider can hold.
 */
export function groupNameProblem(name: unknown): string | undefined {
  return typeof name === "string" && GROUP_NAME.test(name)
    ? undefined
    : "a group's name has 1 to 100 of the characters a-z, A-Z, 0-9, -, _, . and ~, and is not . or ..";
}
