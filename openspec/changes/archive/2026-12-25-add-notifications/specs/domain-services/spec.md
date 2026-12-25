## ADDED Requirements

### Requirement: A built-in service is one service boundary

A service mounted with `defineNotificationsService` SHALL follow the rules of an imported service: the folder
names it, the application calls only its public functions, and only its own members write its entities. It
SHALL NOT appear among installed packages.

#### Scenario: The application writes a notification row

- **WHEN** a function of the application calls `insert` on one of the service's entities
- **THEN** it is refused, as for an imported service

#### Scenario: The application reads the rows

- **WHEN** a report function reads the service's inbox entity
- **THEN** it gets typed rows
