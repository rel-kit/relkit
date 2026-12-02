/** Exposes the realtime publication. */
import { defineService } from "relkit/services";
import announce from "./functions/announce.function.js";

export default defineService({ functions: { announce } });
