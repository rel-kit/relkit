import { defineMiddleware } from "relkit/routes";
import { securityHeaders } from "../../platform/security-headers.js";

export const security = defineMiddleware("*", securityHeaders);
