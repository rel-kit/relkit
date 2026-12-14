import { defineBetterAuthService } from "@relkit/better-auth";
import { auth as authImport } from "./better-auth.js";

export const auth = defineBetterAuthService({ auth: authImport });
