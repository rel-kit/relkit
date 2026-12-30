# error-presentation Specification

## Purpose

Defines the one shape in which RelKit reports a failure to a developer, in a terminal, in redirected
output and as JSON, so every command and the runtime say what was found, what failed, whose file it
is and what to do, in the same way.

## Requirements

### Requirement: Every failure has the same parts

Every error or warning that RelKit itself prints, from the `relkit` CLI, `create-relkit`, the
launcher, the development log, the Inspector's start or the built server's start, SHALL be made of the same parts: a stable code, what happened in one sentence, the location
when one exists, the fix, and the docs link. The found value and the expected value SHALL be shown
when the failed rule compares two values.

#### Scenario: A rule that compares two values

- **WHEN** a function ID does not start with its service ID
- **THEN** the message shows the ID that was found and the ID that was expected

#### Scenario: The same error from two commands

- **WHEN** the same project error is reported by `relkit check` and by `relkit build`
- **THEN** both show the same code, sentence, location, fix and docs link, in the same layout

### Requirement: Terminal layout is labelled and wrapped

In a terminal a failure SHALL print as one headline followed by labelled lines for the cause, the
location, the fix and the docs link. Lines SHALL wrap at the terminal width at a space; a word, path
or URL SHALL NOT be broken. Lines that continue a field SHALL align under its text.

#### Scenario: A narrow terminal

- **WHEN** a failure with a long sentence prints in an 80-column terminal
- **THEN** no line is longer than 80 columns unless it is a single path or URL, and no word is split

#### Scenario: One headline

- **WHEN** a command that shows progress fails in a terminal
- **THEN** the failure prints one headline, and no second line repeats that the command failed

#### Scenario: A located finding shows its source

- **WHEN** `relkit check` reports a finding with a file, line and column in a terminal
- **THEN** the lines of source around it are shown with the position marked

### Requirement: Redirected output keeps its form and its stream

When output is redirected or continuous integration is active, each located finding SHALL begin with
`file:line:column - severity CODE: message` on one line, and a failure without a location SHALL
print `CODE: message` followed by its `next:` and `docs:` lines. No headline or outcome line SHALL be
added. Every failure SHALL be written to the stream, stdout or stderr, that it used before this
capability existed.

#### Scenario: Output piped to a file

- **WHEN** `relkit check` fails with its output redirected
- **THEN** each located finding starts with its file, line, column, severity and code on one line, on stdout

### Requirement: A wrapped error prints one cause, one fix and one docs link

When one failure wraps another, the output SHALL show the innermost failure as the cause and SHALL
print one fix and one docs link. The wrapper SHALL add only context: which command stopped and what
was not changed.

#### Scenario: A command wraps a project finding

- **WHEN** `relkit add` stops because the project check reports one finding
- **THEN** the output has one fix and one docs link, and they belong to the finding

#### Scenario: A fix written for another command

- **WHEN** a catalog fix names the commands it applies to, and the failure is reported under a different command
- **THEN** that fix is not printed, and the fix of the cause is printed in its place

### Requirement: A shown cause is redacted

Every cause SHALL be redacted before it is printed, written to a file, sent between processes or
written as JSON. Redaction SHALL mask credentials in a URL, authorization and cookie values, values
of secret-named fields and the values of environment variables declared secret, and SHALL NOT drop
lines of the cause.

#### Scenario: A database URL with a password

- **WHEN** `relkit db migrate` fails to connect with a URL that holds a password
- **THEN** the output names the host and the driver's reason, and the password appears nowhere in text or JSON

#### Scenario: A provider reply with a token

- **WHEN** a failed provider call's error text holds an `Authorization: Bearer` value
- **THEN** the value is masked in the terminal, in `--json` and in the check's saved diagnostics

### Requirement: A failure says whose file it is

A failure located in a file SHALL say whether the file belongs to the project or was written by the
running command. A failure located only in files the command wrote SHALL be reported as a likely
RelKit bug with the place to report it, and SHALL NOT tell the user to fix their project.

#### Scenario: A generated file fails

- **WHEN** a command writes a file that fails the project check and then rolls it back
- **THEN** the location is marked as generated and rolled back, and the output names where to report it

#### Scenario: A generated file clashes with a project file

- **WHEN** a finding in a generated file relates to a file of the project
- **THEN** the failure is reported as a project error with both locations

### Requirement: A user mistake is not an internal error

A failure caused by the project's code, configuration or environment SHALL carry its own code and
SHALL be printed at error level. `RELKIT_INTERNAL_ERROR` SHALL be used only when the error was thrown
inside RelKit and no cause in the environment is known, and its output SHALL NOT include the source
of RelKit itself. A system error code such as `ENOENT` or `EADDRINUSE` SHALL NOT be published as the
failure's code.

#### Scenario: The application throws while starting

- **WHEN** the application fails at start because a constant name is registered twice
- **THEN** the failure names both files with a code for that mistake, at error level, without lines of RelKit's source

#### Scenario: The port is in use

- **WHEN** `relkit dev` or `relkit start` finds its port taken
- **THEN** the failure has a code for a busy port, names the port and says how to choose another

#### Scenario: The build does not match

- **WHEN** `relkit start` finds a build made by another RelKit version
- **THEN** the failure has its own code, shows the version found beside the one expected and tells the user to run `relkit build`

#### Scenario: A bad option value

- **WHEN** `PORT` is set to a value that is not a port
- **THEN** the failure names the variable, the value found and the range expected

#### Scenario: A database is unreachable

- **WHEN** a command fails because a connection is refused
- **THEN** the failure is reported as an environment error, not as a RelKit bug

### Requirement: Messages name the user's thing

A message SHALL identify what failed by a name the user wrote and its file. It SHALL NOT identify it
by a position in the graph or by another internal path.

#### Scenario: A graph validation failure

- **WHEN** a build stops because an agent's prompt reference is not a valid identity
- **THEN** the message names the agent and its file, and contains no `graph.nodes[` path

### Requirement: Passed-through findings are grouped and summarized

In a terminal, findings that come from TypeScript or the bundler SHALL be grouped by file and line,
SHALL shorten long type text and SHALL end with one line that counts the errors and files. A build
SHALL report its type errors even when the bundler also fails. Output of the package
manager, another tool or the application itself SHALL be passed through under a label that names its
source, shortened in a terminal. The full text SHALL remain available with `--verbose`, which every
command accepts, and in `--json`.

#### Scenario: Three type errors on one line of code

- **WHEN** `relkit build` meets three TypeScript errors on the same line of one file
- **THEN** they print under one location, with long types shortened, followed by `3 type errors in 1 file.`

### Requirement: Order and outcome

A progress line SHALL end before the first line of an error, for every command that shows one. A
cause SHALL be printed before its consequence, and a cleanup failure SHALL be printed after the
failure it followed. In a terminal the last line of a failed command SHALL state the outcome: what
was not built, written or started; output of the application shown under a label comes before
it. A command stopped by the user SHALL print the stop line and no error, and a stopped migration
SHALL add what may already be applied.

#### Scenario: A build with type errors

- **WHEN** `relkit build` fails while a progress line is showing
- **THEN** the progress line ends on its own line, the errors follow, and the last line says nothing was built

#### Scenario: A request that fails

- **WHEN** a handler throws during a request in development
- **THEN** the error line is printed before the line that reports the 500 response

#### Scenario: Ctrl+C during a migration

- **WHEN** the user stops `relkit db migrate` with Ctrl+C
- **THEN** the stop line is printed with a line on what may already be applied and how to check it, and no migration error follows

### Requirement: The JSON error object carries the same parts

With `--json`, a failure SHALL be one object on stdout whose `error` holds `code` and `message` as
before, and additionally the fix, the docs link, the location, the found and expected values, the
owner of the file and the wrapped causes when they exist. `message` SHALL be one sentence. No field
that exists today SHALL be removed or renamed, in this object or in the result objects of commands
that have their own.

#### Scenario: A consumer that reads only code and message

- **WHEN** a script reads `error.code` and `error.message` from a failed `relkit add --json`
- **THEN** both fields are present with the same meaning as before

#### Scenario: A consumer that reads the cause

- **WHEN** a failed `relkit add --json` wraps a project finding
- **THEN** the error object lists the finding with its code, file, line and column

### Requirement: Usage errors show the command to run

An unknown command or subcommand SHALL print its closest match on its own line as a command to run,
above the available commands. A missing required option SHALL print the command with
that option filled in as an example.

#### Scenario: A misspelled subcommand

- **WHEN** a user runs `relkit add constant`
- **THEN** the output shows `relkit add constants` on its own line, before the list of kinds

#### Scenario: A missing option

- **WHEN** a user runs `relkit add route` without `--mode`, or `relkit add middleware` without `--path`
- **THEN** the output shows an example of the whole command with that option

### Requirement: Failures outside a command are caught

A failure raised before a command starts, after it ends or outside its runner SHALL be printed in
the same shape: a failed start of the CLI itself, a failed check stage, an uncaught exception, an
unhandled rejection, several failures at once and a cleanup failure. No raw stack SHALL be printed
without `--verbose`.

#### Scenario: The temporary directory cannot be written

- **WHEN** `relkit check` cannot create its temporary directory
- **THEN** the failure has a code, names the directory and the reason, and prints no stack

#### Scenario: Two failures at once

- **WHEN** two parts of a command fail together
- **THEN** both are shown, and neither is lost

### Requirement: Warnings use the same shape

A warning SHALL be printed through the same printer as an error, with its code, what happened, the
next step and the docs link. This covers deprecation warnings, dependency warnings and scaffold
warnings.

#### Scenario: A deprecated form

- **WHEN** an application uses a form deprecated in 1.x
- **THEN** one `RELKIT_DEPRECATED_*` warning names the form and the replacement, and the command continues

### Requirement: A server that does not start reports its own error

When `relkit start` or a built server fails while starting, the failure SHALL carry the server's own
error as its cause, classified as in development. In production mode the same parts SHALL be written
as structured log records.

#### Scenario: A missing variable under `relkit start`

- **WHEN** the built application needs an environment variable that is not set
- **THEN** one error names the variable and how to set it, whether the server exits or never becomes ready

#### Scenario: The server exits after it was ready

- **WHEN** a server started by `relkit start` exits with a non-zero status after it was ready
- **THEN** the exit is reported with the server's own error

### Requirement: A failure is never lost, renamed or shown as success

A failure SHALL keep the error that caused it. A file that cannot be read or parsed SHALL be
reported as such and SHALL NOT be treated as absent or empty. A step that failed SHALL NOT be
reported as success, and a command that stops midway SHALL say what was and was not done. A failure
SHALL carry the code of what failed, not of a different known case.

#### Scenario: A file without read permission

- **WHEN** a command cannot read a project file because of its permissions
- **THEN** the failure says the file cannot be read, and does not say it was not found

#### Scenario: A reply that cannot be read

- **WHEN** `relkit jobs trigger` receives a success status with a body that is not the expected JSON
- **THEN** the command fails and says the reply could not be read

#### Scenario: A full disk during an add

- **WHEN** `relkit add` cannot write a file because the disk is full
- **THEN** the failure names the disk error, and does not tell the user to run `relkit check`

#### Scenario: A rollback that fails

- **WHEN** a command fails and its rollback also fails
- **THEN** both failures are shown, the files left behind are listed, and "nothing was changed" is not printed

### Requirement: Errors reach the terminal through one path

No RelKit code SHALL write an error or warning to the terminal except through the shared printer,
and none SHALL build or parse a `code: message`, `next:` and `docs:` text by hand. A check in the
pre-push and CI checks SHALL fail when either happens, when a warning or error is logged without a
code, when a `catch` is empty without a comment that says why, and when a `catch` raises another
error without the one it caught, in the packages that print to a terminal, and SHALL name the file
and line. Output inherited from a child process and text in generated server
code are outside that check and SHALL be covered by tests.

#### Scenario: A hand-built message

- **WHEN** a source file builds an error message that contains a `next:` line as text
- **THEN** the check fails and names the file and line

#### Scenario: A message built from array elements

- **WHEN** a source file joins lines of which one starts with `docs:`
- **THEN** the check fails and names the file and line

#### Scenario: A direct write

- **WHEN** a command writes an error with `process.stdout.write` outside the allowed files
- **THEN** the check fails and names the file and line
