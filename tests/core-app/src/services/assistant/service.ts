/** Owns the agent, its tool and the review graph; none of them is a callable member. */
import { defineService } from "relkit/services";

export const assistant = defineService({ functions: [] });
