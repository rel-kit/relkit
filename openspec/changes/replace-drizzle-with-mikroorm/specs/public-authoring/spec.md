# public-authoring Delta

## MODIFIED Requirements

### Requirement: Service and integration factories are immutable public descriptors

The public API SHALL provide `defineService`, `defineServiceRoutes`, `defineDatabase`, `defineEntity`, `defineView`, and `defineBetterAuthService` with inferred immutable types and SHALL reject removed service middleware, eager data-model, Drizzle service and model, and Better Auth adapter forms.

#### Scenario: Removed authoring API is used

- **WHEN** application source uses `defineServiceMiddleware`, `defineDataModel`, `defineDrizzleService`, `defineModel`, or `betterAuthAdapter`
- **THEN** type checking or compilation fails and the diagnostic or the changelog identifies the replacement
