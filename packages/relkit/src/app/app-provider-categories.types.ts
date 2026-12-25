/** The names of the categories of `providers` (design D24). */
import type { PROVIDER_CATEGORIES } from "../contracts/provider-categories.js";

/** A category of `providers`: `ai` holds models, `jobs` job services, `email` email services and
 * `push` push services.
 * @example const category: ProviderCategoryName = "email";
 */
export type ProviderCategoryName = keyof typeof PROVIDER_CATEGORIES;
