# Spec Delta

## ADDED Requirements

### Requirement: Changed TypeScript passes the traits check

A change that edits TypeScript SHALL check every changed TypeScript file in its final state against the
repository's traits, in addition to the `use-effect` review, and SHALL resolve every finding or record
why it does not apply.

#### Scenario: A file changes after its check

- **WHEN** a fix edits a TypeScript file after it passed the traits check
- **THEN** the check runs again on the new content before the task is marked done

#### Scenario: A trait and existing code disagree

- **WHEN** a trait asks for something the nearest `AGENTS.md` or an established RelKit convention forbids
- **THEN** the nearest `AGENTS.md` decides, and the disagreement is recorded in the change

### Requirement: Each phase has an independent Effect review

Each implementation phase SHALL be reviewed against the `use-effect` skill and the traits by a reviewer
that did not write the phase's code. A phase SHALL NOT be marked complete while that reviewer has an
open finding.

#### Scenario: A phase is finished

- **WHEN** the last implementation task of a phase is done
- **THEN** the reviewer reads the phase's whole diff, reports each finding with its rule, file and line,
  and the phase is complete only after the findings are fixed and the reviewer has read the new diff

#### Scenario: The author reviews its own work

- **WHEN** the session that wrote a phase's code also reports the Effect review as passed
- **THEN** the review does not count and the phase stays open

### Requirement: The Effect reviewer is a defined agent

The repository SHALL define the Effect reviewer as an agent whose instructions load the `use-effect`
skill and forbid it to edit files, and the working guide for agents SHALL name the traits and the
reviewer.

#### Scenario: A contributor looks for the rule

- **WHEN** a contributor reads the working guide's section on Effect work
- **THEN** it names the traits directory, the traits check and the reviewer agent
