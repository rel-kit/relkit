/** A server that sends needs no `firebase`: here the optional peer cannot be loaded at all. */
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { fcm } from "../src/index.js";
import { startFcmStub, type FcmStub } from "./fcm-stub.js";
import { adapter, context, message, TOKEN } from "./fixture.js";

const absent = vi.hoisted(() => () => {
  throw new Error("firebase is not installed");
});
vi.mock("firebase/app", absent);
vi.mock("firebase/installations", absent);
vi.mock("firebase/messaging", absent);

let stub: FcmStub;
beforeAll(async () => {
  stub = await startFcmStub();
});
afterAll(() => stub.stop());

test("the entry is configured and a push is sent without firebase", async () => {
  await expect(import("firebase/messaging")).rejects.toThrow();
  expect(fcm().adapterId).toBe("fcm");
  const provider = await adapter(stub);
  expect(await provider.send(message(), TOKEN, context())).toMatchObject({ status: "accepted" });
});
