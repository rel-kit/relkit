---
"relkit": patch
---

The generated server gives an agent adapter a native thread ID scoped to the application, environment, state profile and epoch, agent and owner (`relkit-thread:` followed by a SHA-256), instead of the public thread ID the client chose. Before, two owners, or two agents sharing a LangGraph checkpointer, that used the same thread ID shared one LangGraph thread: a second owner's run continued the first owner's conversation, and a DeepAgents bucket backend shared its thread prefix the same way. The public thread ID, the stored thread and its history are unchanged.

Upgrading: native state stored under the public thread IDs (LangGraph checkpoints, DeepAgents files on a bucket) is not read after the upgrade. A run that was waiting for an approval cannot be resumed, and the next run of an existing thread starts with empty native state; the thread and its history stay. Finish or stop waiting runs before upgrading. Applications that call `invokeAgent` directly choose their own thread IDs and are not changed.
