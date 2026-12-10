const previousSecret = process.env.BETTER_AUTH_SECRET;
const previousURL = process.env.BETTER_AUTH_URL;
process.env.BETTER_AUTH_SECRET = "isolated-test-secret-never-use-in-production-12345";
process.env.BETTER_AUTH_URL = "http://127.0.0.1:3000";
let application: TestApplication | undefined;
try {
  // The test database is in-memory SQLite with every table of the entities; it never touches
  // your local database.
  application = await createTestApplication(config, {
    projectRoot: resolve(import.meta.dir, ".."),
    env: {
      BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    },
  });
