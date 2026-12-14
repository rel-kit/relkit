/** Serves the application's Better Auth instance at /api/auth against the default database service. */
import { defineBetterAuthService } from "@relkit/better-auth";
import { auth as betterAuth } from "./better-auth.js";

export const auth = defineBetterAuthService({ auth: betterAuth });
