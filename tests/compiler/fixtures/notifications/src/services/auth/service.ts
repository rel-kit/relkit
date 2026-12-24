/** The application's sign-in, with an instance that needs neither tables nor a secret. */
import { defineBetterAuthService } from "@relkit/better-auth";
import { instance } from "./instance.js";

export const auth = defineBetterAuthService({ auth: instance });
