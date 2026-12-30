# Spec Delta

## ADDED Requirements

### Requirement: The error log of a failed request names what failed

Every failure that ends a request in a generic 500 SHALL write exactly one error log record that
names the function that failed, also when another function called it, or the route or middleware when no function is involved, and carries the request ID of the
response. In production the record SHALL carry no message, stack or file name. In development the record SHALL name the function's
file; when a handler throws, the file and line of the throw; when output validation fails, each
field by path with the type expected and the kind of value received. A received value and the
validation library's own message SHALL NOT be logged. A request's error records SHALL be written
before the record that reports its status, and records of parallel requests SHALL stay paired with
their own request. The response body SHALL stay
as the "Internal failures stay out of the response" requirement defines it.

#### Scenario: Output validation fails

- **WHEN** a function returns an object without a field its output schema requires
- **THEN** the error log names the function, its file and the missing field with the expected type, and the response body is the generic 500

#### Scenario: A handler throws

- **WHEN** a handler throws a `TypeError` during a request in development
- **THEN** the error log names the function and the file and line of the throw, and is printed before the line that reports the 500 response

#### Scenario: An undeclared error

- **WHEN** a handler fails with an error the function does not declare
- **THEN** one error record with the function and the request ID is written, where none was before

#### Scenario: A value that fails validation

- **WHEN** output validation fails on a field that holds a customer's email address
- **THEN** the log names the field and says a string was received, and the address appears nowhere

#### Scenario: A middleware fails

- **WHEN** a middleware throws before any function runs
- **THEN** one error record names the middleware and the request ID

#### Scenario: A function called by another one fails

- **WHEN** a function calls a second one, whose output schema refuses its return value
- **THEN** the error record names the second function and its file

### Requirement: Failed background work is recorded

A job attempt and an event delivery that fail SHALL each write exactly one error log record, whichever
service runs them and also when that service tries again. The record SHALL name the task or function,
the job and run or the event, and the attempt. In development it SHALL say what was thrown and name the
file; in production it SHALL carry no message, stack or file name. Work that was cancelled, and a task
that only waits, SHALL write none. Each worker that keeps failing for the same reason SHALL
report that reason once until it works again.

#### Scenario: A job attempt fails

- **WHEN** a task throws on its first attempt in development
- **THEN** one error record names the task, its file, the run and attempt 1, and says what was thrown

#### Scenario: An event handler fails in production

- **WHEN** a function that reacts to an event throws an error that quotes a customer's email address
- **THEN** one error record names the function and the event, and the address appears nowhere

#### Scenario: The database goes down

- **WHEN** the jobs database refuses connections for a minute while the server runs
- **THEN** each worker writes one record for that outage, and it names the address that refused
