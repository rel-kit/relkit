# Spec Delta

## ADDED Requirements

### Requirement: Test replacements use the configuration's keys

The test harness SHALL accept replacements keyed as the application's configuration is: by the
configuration key (`database`, `cache`, `storage`, `providers`) and the entry's name. It SHALL accept
`fakes: "all"`, which gives every entry that has a test fake that fake, and SHALL expose each fake at
`app.fakes.<key>.<entry>`. A replacement SHALL still be explicit: without `fakes` and without a
replacement, a binding that cannot start SHALL fail the test start.

#### Scenario: Every fake

- **WHEN** a test starts the application with `fakes: "all"`
- **THEN** every store and provider entry is its fake, and `app.fakes.storage.assets` is the fake of the
  entry `storage.assets`

#### Scenario: One entry of the test's own

- **WHEN** a test passes `fakes: "all"` and `replace: { storage: { assets: myFake } }`
- **THEN** `storage.assets` is `myFake` and every other entry is its fake

#### Scenario: Nothing is asked for

- **WHEN** a test passes neither option and a configured binding cannot start
- **THEN** test startup fails with the binding's identity

#### Scenario: The earlier keys

- **WHEN** a test passes `providers: { bucket: { assets: fake } }`, keyed by capability
- **THEN** it works as before with a deprecation warning that names `replace`

#### Scenario: The earlier switch

- **WHEN** a test passes `resourceProviders: "fake"`
- **THEN** it works as before with a deprecation warning that names `fakes: "all"`

#### Scenario: An entry without a fake

- **WHEN** `fakes: "all"` meets an entry whose adapter has no test fake
- **THEN** test startup fails and names the entry and `replace`

### Requirement: Provider fakes follow the category

For an entry of a `providers` category, a replacement and its fake SHALL be addressed with the category:
`replace.providers.<category>.<entry>` and `app.fakes.providers.<category>.<entry>`. An application that
keeps the flat `providers` map SHALL be addressed as it is written, `providers.<entry>`.

#### Scenario: A provider entry in a category

- **WHEN** a test passes `fakes: "all"` and `replace: { providers: { email: { marketing: myFake } } }`
- **THEN** `providers.email.marketing` is `myFake`, and `app.fakes.providers.email.transactional` is the
  fake of the other email entry

#### Scenario: The flat map

- **WHEN** the application keeps `providers: { email: resend() }` and a test passes `fakes: "all"`
- **THEN** that entry's fake is at `app.fakes.providers.email`
