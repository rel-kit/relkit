/** Declares the echo service boundary and its public members. */
import { defineService } from "relkit/services";

export const echo = defineService({ functions: ["echo.echo"] });
