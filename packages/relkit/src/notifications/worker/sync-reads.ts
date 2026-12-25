/** What the worker reads before it changes a group, a user or a message at a provider. */
import { Effect } from "effect";
import type { ServiceTables } from "../service/context.js";
import { UNFINISHED } from "../service/delivery-rows.js";
import { groupsOf } from "../service/memberships.js";
import { MAX_ROWS } from "../service/row-pages.js";
import type { ClaimedDelivery } from "./delivery.types.js";
import { statement } from "./statement.js";

/**
 * The reads of the store for every call but a push.
 * @param tables - The repositories, outside every invocation.
 * @returns The reads.
 */
export function syncReadsOf({ deliveries, devices, memberships }: ServiceTables) {
  return {
    delivery: Effect.fn("DeliveryStore.delivery")((id: string) =>
      statement("delivery.read", () => deliveries.findOne({ where: { id } })),
    ),
    deviceAt: Effect.fn("DeliveryStore.deviceAt")((addressHash: string) =>
      statement("device.read", () => devices.findOne({ where: { addressHash } })),
    ),
    devicesOf: Effect.fn("DeliveryStore.devicesOf")((userId: string) =>
      statement("devices.read", () => devices.findMany({ where: { userId }, limit: MAX_ROWS })),
    ),
    groupsOf: Effect.fn("DeliveryStore.groupsOf")((userId: string) =>
      statement("groups.read", () => groupsOf({ memberships }, userId)),
    ),
    isMember: Effect.fn("DeliveryStore.isMember")((userId: string, group: string) =>
      statement("membership.read", () => memberships.findOne({ where: { userId, group } })).pipe(
        Effect.map((membership) => membership !== null),
      ),
    ),
    /** The other calls about members of groups that run now, and a removal of the user that has not
     * ended, for the provider would lose with it what a call before it had set. A removal counts
     * also when its worker died: it is made again without a look at the groups, as no other call is. */
    syncsUnderWay: Effect.fn("DeliveryStore.syncsUnderWay")(
      ({ id, connection, userId }: ClaimedDelivery, now: Date) =>
        statement("syncs.read", () =>
          deliveries.findMany({
            where: {
              connection,
              id: { $ne: id },
              $or: [
                {
                  kind: { $in: ["join", "leave", "forget"] },
                  state: "sending",
                  leaseUntil: { $gt: now },
                },
                { kind: "forget", userId, state: { $in: UNFINISHED } },
              ],
            },
            limit: MAX_ROWS,
          }),
        ),
    ),
  };
}
