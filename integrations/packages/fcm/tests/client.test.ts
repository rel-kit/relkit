import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fcmWeb, type FcmWebOptions } from "../src/client/index.js";
import { firebase, resetFirebase } from "./firebase-stub.js";

vi.mock("firebase/app", async () => (await import("./firebase-stub.js")).app);
vi.mock("firebase/installations", async () => (await import("./firebase-stub.js")).installations);
vi.mock("firebase/messaging", async () => (await import("./firebase-stub.js")).messaging);

const options: FcmWebOptions = {
  firebaseConfig: { apiKey: "AIza", appId: "1:2:web:3", projectId: "shop", messagingSenderId: "2" },
  vapidKey: "BPub",
};
const events = () => ({ onAddress: vi.fn(), onMessage: vi.fn() });
const names = () => firebase.log.map(([name]) => name);

beforeEach(resetFirebase);
afterEach(() => vi.unstubAllGlobals());

it("registers by installation ID, with the public key and an app of its own", async () => {
  const client = fcmWeb({ ...options, locale: "ar" });
  expect(client).toMatchObject({ adapter: "fcm", targets: "device", locale: "ar" });
  expect(await client.register(events())).toEqual({ kind: "fid", fid: "fid-2" });
  expect(firebase.log.at(-1)).toEqual(["register", "relkit-push", { vapidKey: "BPub" }]);
});

it("keeps the installation while the browser is subscribed", async () => {
  const client = fcmWeb(options);
  await client.register(events());
  firebase.log = [];
  expect(await client.register(events())).toEqual({ kind: "fid", fid: "fid-2" });
  expect(names()).toEqual(["register"]);
});

it("reports the address that replaces the first", async () => {
  const listener = events();
  await fcmWeb(options).register(listener);
  firebase.onRegistered!("fid-9");
  expect(listener.onAddress).toHaveBeenLastCalledWith({ kind: "fid", fid: "fid-9" });
});

it("deletes the registration at Firebase", async () => {
  const client = fcmWeb(options);
  await client.register(events());
  firebase.log = [];
  await client.unregister();
  expect(names()).toEqual(["unregister"]);
});

it("ends the browser's subscription when Firebase is out of reach, and registers afresh", async () => {
  const client = fcmWeb(options);
  await client.register(events());
  firebase.log = [];
  firebase.reachable = false;
  await expect(client.unregister()).rejects.toThrow("fid-unregister-failed");
  expect(names()).toEqual(["unregister", "unsubscribe"]);
  firebase.reachable = true;
  expect(await client.register(events())).toEqual({ kind: "fid", fid: "fid-3" });
});

it("leaves the subscription of the application's own service worker alone", async () => {
  firebase.registration = { scope: "https://shop.example/", subscribed: true };
  firebase.reachable = false;
  await expect(fcmWeb(options).unregister()).rejects.toThrow("fid-unregister-failed");
  expect(firebase.registration.subscribed).toBe(true);
});

it("fails when Firebase refuses the registration or the browser", async () => {
  firebase.reachable = false;
  await expect(fcmWeb(options).register(events())).rejects.toThrow("fid-registration-failed");
  firebase.supported = false;
  await expect(fcmWeb(options).register(events())).rejects.toThrow("does not work in this browser");
});

it("hands on a push that arrives, with its link apart from its values", async () => {
  const listener = events();
  await fcmWeb(options).register(listener);
  firebase.onMessage!({
    notification: { title: "Shipped", body: "On its way" },
    data: { order: "1", url: "https://shop.example/orders/1" },
  });
  firebase.onMessage!({ fcmOptions: { link: "https://shop.example/" } });
  expect(listener.onMessage.mock.calls).toEqual([
    [
      {
        title: "Shipped",
        body: "On its way",
        url: "https://shop.example/orders/1",
        data: { order: "1" },
      },
    ],
    [{ title: "", url: "https://shop.example/", data: {} }],
  ]);
});

it("knows a browser without storage", () => {
  const client = fcmWeb(options);
  expect(client.isSupported()).toBe(true);
  vi.stubGlobal("navigator", { cookieEnabled: false });
  expect(client.isSupported()).toBe(false);
});

it("refuses a service account's key and settings that are not whole", () => {
  const { firebaseConfig } = options;
  const account = { ...firebaseConfig, private_key: "-----BEGIN" };
  expect(() => fcmWeb({ ...options, firebaseConfig: account })).toThrow("stays on the server");
  const partial = { ...firebaseConfig, appId: "" };
  expect(() => fcmWeb({ ...options, firebaseConfig: partial })).toThrow("needs appId");
  expect(() => fcmWeb({ ...options, vapidKey: "" })).toThrow("vapidKey");
});
