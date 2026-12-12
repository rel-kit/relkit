# http-runtime Delta

## ADDED Requirements

### Requirement: The client contract carries a content components hash

When an application's content blocks name components, the client contract manifest SHALL carry one optional
field with a hash of those components' sources, in development and in production builds. A manifest without
the field SHALL remain valid, and an application without content SHALL NOT write it. `relkit client pull`
SHALL record the hash it pulled, and `relkit client check` SHALL compare the recorded hash with the
backend's.

#### Scenario: An application without content

- **WHEN** a frontend pulls the contract of an application that declares no content
- **THEN** the manifest holds no components hash and `relkit client check` passes as before

#### Scenario: Components were pulled

- **WHEN** a frontend runs `relkit client pull` with `--components` against a backend with content blocks
- **THEN** the pulled contract records the backend's components hash

#### Scenario: A production backend

- **WHEN** a frontend runs `relkit client check` against a production build
- **THEN** the manifest carries the components hash and the backend serves no component source
