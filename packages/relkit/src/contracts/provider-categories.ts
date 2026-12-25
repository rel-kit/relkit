/**
 * The categories of `defineApp`'s `providers` (design D24) and the capability each one holds,
 * declared once: `defineApp` reads it to group entries, `relkit check` to show the category form of
 * a flat map, and the test harness and `relkit migrate` to address an entry by category.
 */

/** The categories of `providers` and the capability each one holds. */
export const PROVIDER_CATEGORIES = Object.freeze({
  ai: "model",
  jobs: "job",
  email: "email",
  push: "push",
} as const);

/** The category of `providers` that holds each capability; the inverse of `PROVIDER_CATEGORIES`. */
export const PROVIDER_CATEGORY_OF_CAPABILITY: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(
    Object.entries(PROVIDER_CATEGORIES).map(([category, capability]) => [capability, category]),
  ),
);
