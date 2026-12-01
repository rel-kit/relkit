---
"@relkit/cli": patch
---

A DeepAgents agent with a RelKit bucket as its `backend` resumes on the generated server. The server registered such an agent's engine target with the agent's input schema, so the engine validated the resume reply (`{ decisions }`) as a new input and the run failed with `RELKIT_INPUT_VALIDATION`. The target now accepts the value it is given: the adapter validates a new run's input, and the resume admission validates a reply against the waiting request.
