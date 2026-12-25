const app = await createTestApplication(config, {
  projectRoot,
  fakes: "all",
  context: { auth: { getSession: async () => ({ user: { id: "ada" } }) } },
});

const device = {
  installationId: "0b5f7c1e-6a0f-4c39-9a55-3f0c1f0a7a10",
  adapter: "acme-push",
  platform: "web",
  address: { kind: "token", token: "tok_ada" },
};
const register = ({ http }: TestApplication) =>
  http.post("/notifications/devices", { json: device });

beforeAll(() => register(app));
afterAll(() => app.close());
