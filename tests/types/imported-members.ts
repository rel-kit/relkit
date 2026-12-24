/**
 * The member types of a built export (Labs): a member is found in its module by its word and kind, a
 * hook becomes a function of its schemas, and a member the declaration does not name takes anything,
 * through the client of every kind.
 */
import { defineCache } from "relkit/cache";
import { defineEvent } from "relkit/events";
import { defineError, defineFunction } from "relkit/functions";
import type {
  CacheClientFor,
  EventClientFor,
  FunctionClientFor,
  TaskClientFor,
} from "relkit/functions";
import { defineTask } from "relkit/jobs";
import { s } from "relkit/schema";
import { exportService, type ImportedMemberOf, type MemberOfModule } from "relkit/services";

const charge = defineFunction({
  input: s.object({ amount: s.number() }),
  output: s.object({ reference: s.string() }),
  handler: async () => ({ reference: "r" }),
});
const settle = defineTask({
  version: "1",
  input: s.object({ day: s.string() }),
  output: s.string(),
  handler: async ({ day }) => day,
});
const paid = defineEvent({ id: "moyasar_paid", input: s.object({ orderId: s.string() }) });
const receipts = defineCache({ key: s.string(), value: s.number() });
const declined = defineError({
  id: "declined",
  data: s.object({ reason: s.string() }),
  message: "The payment was declined.",
});
const getCustomer = exportService.hook({
  description: "Returns the customer.",
  input: s.object({ orderId: s.string() }),
  output: s.object({ email: s.string() }),
});

/** A module that also exports a value and a function of another name. */
type Charges = { charge: typeof charge; status: typeof charge; limit: number };

interface Built {
  readonly hooks: { readonly getCustomer: typeof getCustomer };
  readonly "~members"?: {
    readonly "function:charge": MemberOfModule<Charges, "function", "charge">;
    // The only task of its module, exported under another name.
    readonly "task:settle": MemberOfModule<
      { settleDay: typeof settle; limit: number },
      "task",
      "settle"
    >;
    readonly "event:paid": MemberOfModule<{ paid: typeof paid }, "event", "paid">;
    readonly "cache:receipts": MemberOfModule<{ receipts: typeof receipts }, "cache", "receipts">;
    readonly "error:declined": MemberOfModule<{ declined: typeof declined }, "error", "declined">;
  };
}

declare const call: FunctionClientFor<ImportedMemberOf<Built, "function:charge">>;
void call({ amount: 1 }).then(({ reference }) => reference.length);
// @ts-expect-error The function has no such field.
void call({ amount: 1, amonut: 1 });

declare const tasks: TaskClientFor<ImportedMemberOf<Built, "task:settle">>;
void tasks.trigger({ day: "2026-12-24" });
// @ts-expect-error The day is a string.
void tasks.trigger({ day: 24 });

declare const events: EventClientFor<ImportedMemberOf<Built, "event:paid">>;
void events.publish({ orderId: "o-1" });
// @ts-expect-error The event has no such field.
void events.publish({ order: "o-1" });

declare const cache: CacheClientFor<ImportedMemberOf<Built, "cache:receipts">>;
void cache.set("o-1", 1);
// @ts-expect-error The cache holds numbers.
void cache.set("o-1", "1");

export const error: typeof declined = {} as ImportedMemberOf<Built, "error:declined">;

declare const hook: FunctionClientFor<ImportedMemberOf<Built, "hook:getCustomer">>;
void hook({ orderId: "o-1" }).then(({ email }) => email.length);
// @ts-expect-error A hook takes the input of its schema.
void hook({ order: "o-1" });

/** An export built before its declaration named the members. */
interface Earlier {
  readonly hooks: {};
}
declare const earlierCall: FunctionClientFor<ImportedMemberOf<Earlier, "function:charge">>;
void earlierCall({ anything: true }).then((result) => result.reference);
declare const earlierTasks: TaskClientFor<ImportedMemberOf<Earlier, "task:settle">>;
void earlierTasks.trigger({ anything: true });
declare const earlierEvents: EventClientFor<ImportedMemberOf<Earlier, "event:paid">>;
void earlierEvents.publish({ anything: true });
declare const earlierCache: CacheClientFor<ImportedMemberOf<Earlier, "cache:receipts">>;
void earlierCache.set("o-1", { anything: true });
