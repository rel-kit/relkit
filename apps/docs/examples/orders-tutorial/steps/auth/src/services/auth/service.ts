/** Serves the tutorial's Better Auth instance at /api/auth against the sole database's native tables. */
import { defineBetterAuthService } from "@relkit/better-auth";
import { auth as authImport } from "./better-auth.js";

export const auth = defineBetterAuthService({ auth: authImport });
