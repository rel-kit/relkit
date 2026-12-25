## ADDED Requirements

### Requirement: Paged queries are cached by their input

`useInfiniteRoute` SHALL key its cache by the route and by the input of the first page, so two lists of one
route with different inputs do not share an entry.

#### Scenario: Two filters of one route

- **WHEN** a page shows the list of all rows and the list of unread rows of one route
- **THEN** each shows its own rows
