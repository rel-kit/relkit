/** Codes `relkit check` reports for dependency lists and for the constants they name. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const dependencyCodes = [
  {
    code: "RELKIT_DEPENDENCY_PRIVATE",
    title: "A dependency is internal to another service",
    happened:
      "A function, task or event function lists a name of another service that the service does not list, such as `orders.priceOrder` when `orders` lists only `orders.createOrder`. A service shares only the functions, events, tasks and jobs it lists. Its caches, buckets, channels, agents, emails, PDFs, notifications, constants and prompts stay inside it, named one by one or as a whole service. A route or an agent tool that names a function the notifications service keeps to itself gets this code too.",
    fix: "Add the name to the other service's list in its `service.ts`, at the line the message gives, or call a function that service lists. For a function of the notifications service, call one of your own functions and send the notification there.",
  },
  {
    code: "RELKIT_DEPENDENCY_CYCLE",
    title: "Functions call each other in a cycle",
    happened:
      "A function reaches itself through the functions it lists by name, such as `orders.ping` listing `orders.pong` and `orders.pong` listing `orders.ping`, or a function listing itself. A whole-service entry counts as a call to every function it gives. The message shows the shortest path. It is always an error.",
    fix: "Move the shared work into a function both call, or leave one call out. Where a whole-service entry is on the path, name the functions one by one and leave one call out.",
  },
  {
    code: "RELKIT_DUPLICATE_CONSTANT",
    title: "A constant is registered twice",
    happened:
      "Two `defineConstants` calls register the same name. Constants share one set of names across the application, so it could not start.",
    fix: "Rename the constant in one of the two files, or keep it in one file only.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
