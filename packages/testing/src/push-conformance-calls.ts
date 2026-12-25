/** One call of each operation of a push adapter, for the cases that look at all of them. */
import type { PushContext, PushProvider } from "relkit/notifications/provider";
import {
  can,
  firstMember,
  idOf,
  pushMessage,
  USER,
  type PushAbility,
} from "./push-conformance-kit.js";
import type { PushConformanceOptions } from "./push-conformance.types.js";

/** One operation, and a call of it. */
export interface Operation {
  readonly name: string;
  /** The ability that asks for it; `send` needs none. */
  readonly ability?: PushAbility;
  readonly run: (adapter: PushProvider<unknown, unknown>, context: PushContext) => Promise<unknown>;
}

/** Lists the operations the adapter declares and has. */
export async function operationsOf(options: PushConformanceOptions): Promise<readonly Operation[]> {
  const member = firstMember(options);
  const group = "conformance-private";
  const operations: readonly Operation[] = [
    { name: "send", run: (adapter, context) => adapter.send(pushMessage(), member, context) },
    {
      name: "sync of a join",
      ability: "groups",
      run: (adapter, context) => adapter.sync!({ kind: "join", group, member }, context),
    },
    {
      name: "sync of a leave",
      ability: "groups",
      run: (adapter, context) => adapter.sync!({ kind: "leave", group, member }, context),
    },
    {
      name: "sync of a forget",
      ability: "forget",
      run: (adapter, context) => adapter.sync!({ kind: "forget", userId: idOf(USER) }, context),
    },
    {
      name: "cancel",
      ability: "cancel",
      run: (adapter, context) => adapter.cancel!("conformance-message", context),
    },
    {
      name: "identify",
      ability: "identify",
      // Its token is the answer itself, so only its errors and logs are looked at.
      run: async (adapter, context) => {
        await adapter.identify!(idOf(USER), context);
      },
    },
  ];
  const usable = await Promise.all(
    operations.map(({ ability }) => ability === undefined || can(options, ability)),
  );
  return operations.filter((_operation, index) => usable[index]);
}
