/** Pure boot metadata helpers run before the generation lifetime is acquired. */
export const SERVER_BOOTSTRAP_SOURCE = `
function tokenFrom(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : undefined;
}
function resolveEnvironment(value, nodeEnvironment) {
  if (value === "development" || value === "test" || value === "production") return value;
  return nodeEnvironment === "production" ? "production" : "development";
}
`;
