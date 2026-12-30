# Spec Delta

## ADDED Requirements

### Requirement: A failed start or reload reports the application's error

When the application fails while starting or reloading, the development server SHALL report the
application's own error with its code, file and line at error level. It SHALL NOT print the
application's error output at warning level, SHALL NOT print lines of RelKit's source, and SHALL NOT
report the failure as `RELKIT_INTERNAL_ERROR` when the application's error is known. The error SHALL
be printed before the application's own output. A failed first check SHALL list its findings as
findings, not as one block of text. A watcher failure and a crash of the reload worker SHALL each
carry a code. Type errors in watch mode SHALL use the same layout as `relkit check`.

#### Scenario: A mistake in the application stops the first start

- **WHEN** `relkit dev` starts an application that throws while it loads
- **THEN** one error names the mistake, its file and line, and the last line says the application did not start

#### Scenario: A type error after a save

- **WHEN** a saved file has a type error while `relkit dev` runs
- **THEN** the error prints in the layout `relkit check` uses for the same error

#### Scenario: The first check fails

- **WHEN** `relkit dev` starts in a project with two compiler errors
- **THEN** both are printed as findings with their locations, and `--json` lists them as causes

#### Scenario: The application exits while serving

- **WHEN** the application exits on its own after `relkit dev` reported it ready
- **THEN** the reason is printed as an error before the shutdown line, and the command exits non-zero

#### Scenario: A long output before the error

- **WHEN** the application prints more than the retained amount of output and then throws while starting
- **THEN** the error is still shown, first, followed by the end of the application's output
