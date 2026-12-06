/** The announcement rows the feed functions read: the message and its creation time. */
import { defineEntity } from "relkit/database";

export const Announcement = defineEntity("Announcement", (t) => ({
  id: t.id(),
  message: t.string(),
  // An ISO 8601 string, as the feed returns it; the column is `created_at`.
  createdAt: t.string(),
}));
