---
"relkit": patch
"@relkit/cli": patch
---

Fixed: `relkit dev` serves the new values after you edit a constants file, a prompt file or a module one of them imports. Before, handlers kept the values from the start until you restarted it, and a handler that read a new key failed with a 500. The server reloads in the same process, and restarts when an agent, tool, task, job, channel or middleware imports the file. Agents also keep working after a reload; before, a call to one failed until a restart.
