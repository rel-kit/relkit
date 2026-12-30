/** Codes of what the machine refused: a file, the disk, a port or a connection. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const systemCodes = [
  {
    code: "RELKIT_CONNECTION_FAILED",
    title: "A server could not be reached",
    happened:
      "A connection was refused, timed out or found no such host. The server is not running, or its address is wrong.",
    fix: "Start the server the message names, or correct its address in your environment variables, then run the command again.",
  },
  {
    code: "RELKIT_DISK_FULL",
    title: "The disk is full",
    happened: "RelKit could not write a file because no space is left on the disk.",
    fix: "Free some disk space, then run the command again.",
  },
  {
    code: "RELKIT_FILE_ACCESS",
    title: "A file could not be opened",
    happened:
      "The operating system refused RelKit access to a file or folder, or did not let it remove one.",
    fix: "Give your user access to the file or folder in the message, then run the command again.",
  },
  {
    code: "RELKIT_FILE_MISSING",
    title: "A file or program is missing",
    happened: "RelKit needed a file or a program that is not on this machine.",
    fix: "Restore the file, or install the program, that the message names, then run the command again.",
  },
  {
    code: "RELKIT_FILES_LIMIT",
    title: "Too many files are open",
    happened:
      "The system limits how many files one process may open, and the command reached the limit.",
    fix: "Raise the limit, for example with `ulimit -n 10240` in the same terminal, then run the command again.",
  },
  {
    code: "RELKIT_FILE_KIND",
    title: "A path is not of the expected kind",
    happened:
      "A command found a file where it needed a folder, or a folder where it needed a file.",
    fix: "Correct the path the message names, or the option it came from, then run the command again.",
  },
  {
    code: "RELKIT_PORT_IN_USE",
    title: "The port is already in use",
    happened: "Another process listens on the port the command needs.",
    fix: "Stop the process that uses the port, or choose another one with `--port`, then run the command again.",
  },
  {
    code: "RELKIT_PORT_UNAVAILABLE",
    title: "The server may not listen on the address",
    happened:
      "Nothing else uses the port, but the system refused it: the port needs more rights than the process has, or the machine does not have the address.",
    fix: "Choose a port from 1024 up with `--port`, or set `RELKIT_HOSTNAME` to an address of this machine, such as `0.0.0.0`.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
