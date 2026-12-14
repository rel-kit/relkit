/** Serves the application's Better Auth instance at /api/auth against the database service. */
import { defineBetterAuthService } from "@relkit/better-auth";
import { auth as authImport } from "./better-auth.js";

export const auth = defineBetterAuthService({ auth: authImport });
