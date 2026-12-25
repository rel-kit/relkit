/**
 * The live channel of one user's inbox (design D9). An event is a notice: the table is the truth,
 * so one that is lost costs a client nothing but the wait for its next read.
 */
import { keepDefinition } from "../../invocation/kept-definition.js";
import { defineChannel } from "../../realtime/channel.js";
import { markHeldChannel } from "../../realtime/held-channel.js";
import { s } from "../../schema/index.js";
import { currentUserOf } from "./context.js";

/** Defines the channel with its events held until the commit; a mount defines it again with this. */
const defineHeldChannel = ((options: Parameters<typeof defineChannel>[0]) =>
  keepDefinition(
    markHeldChannel(defineChannel(options)),
    defineHeldChannel as never,
    options,
  )) as typeof defineChannel;

export const inbox = defineHeldChannel({
  description: "Tells a signed-in user that their inbox has changed.",
  params: s.object({ userId: s.string() }),
  events: {
    created: s.object({
      id: s.string(),
      notification: s.string(),
      title: s.string(),
      body: s.string().nullable(),
      url: s.string().nullable(),
    }),
    updated: s.object({}),
  },
  client: {
    // It runs before every frame, so it reads no database.
    authorize: async ({ userId }, context) => userId === (await currentUserOf(context)),
  },
});
