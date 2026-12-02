/** Publishes an announcement over HTTP. */
import { defineRoute } from "relkit/routes";
import announcements from "@app/services/announcements/service.js";

export const POST = defineRoute({ target: announcements.announce });
