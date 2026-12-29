/** Codes reported by cli. */
import type { DiagnosticCodeEntry } from "./codes.types.js";

export const cliCodes = [
  {
    code: "RELKIT_ADD_API_UNAVAILABLE",
    title: "Scaffolding support could not be loaded",
    happened:
      "`relkit add` could not load the `create-relkit` package it uses to add files to your project.",
    fix: "Reinstall `@relkit/cli` as a development dependency of the project, then run `relkit add` again.",
  },
  {
    code: "RELKIT_ADD_CANCELLED",
    title: "relkit add was cancelled",
    happened: "You cancelled `relkit add` before it finished, so no changes were kept.",
    fix: "Run `relkit add` again when you are ready.",
  },
  {
    code: "RELKIT_ADD_COLLISION",
    title: "Added code would overwrite existing code",
    happened:
      "`relkit add` found a file, service or `package.json` entry that already exists with different content, so it stopped instead of overwriting it.",
    fix: "Choose a different name, or rename or remove the existing file or entry named in the message, then run `relkit add` again.",
  },
  {
    code: "RELKIT_ADD_INSTALLATION_FAILED",
    title: "Dependency installation failed after relkit add",
    happened:
      "Installing the packages the added code needs failed, so the changes to your project were not kept.",
    fix: "Read the package manager's output, fix the cause (often network or registry access), then run `relkit add` again. `--no-install` skips this step.",
  },
  {
    code: "RELKIT_ADD_INVALID_PROJECT",
    title: "Project cannot be extended by relkit add",
    happened:
      "`relkit add` needs a RelKit project with a valid `package.json` and `relkit.config.ts`, and found a missing file, invalid `package.json` field or service layout problem.",
    fix: "Run the command from your project root (or pass `--project-root`), and fix the file named in the message.",
  },
  {
    code: "RELKIT_ADD_UNSUPPORTED_SOURCE_SHAPE",
    title: "Source file is too customized to edit",
    happened:
      "`relkit add` needs to edit a file in your project, but the file no longer has a shape it can safely change, such as an app or database service it cannot find.",
    fix: "Make the change by hand using the docs for what you are adding, or restore the file named in the message to its generated shape.",
  },
  {
    code: "RELKIT_ADD_USAGE",
    title: "Invalid relkit add arguments",
    happened:
      "`relkit add` received an unknown kind, an invalid name, conflicting options or an option without its value.",
    fix: "Run `relkit add --help` to see the accepted kinds and options, then run the command again.",
  },
  {
    code: "RELKIT_ADD_VALIDATION_FAILED",
    title: "Project check failed after relkit add",
    happened:
      "`relkit add` made its changes and ran the project check, which found errors, so the changes were not kept. When every error is in a file the command wrote, it is likely a bug in RelKit, and the message says where to report it.",
    fix: "Fix the errors the message lists in your project, then run `relkit add` again.",
  },
  {
    code: "RELKIT_ARTIFACT_WRITE_FAILED",
    title: "Generated files could not be written",
    happened:
      "RelKit checked your project but could not write the generated files to `.relkit/generated`.",
    fix: "Make sure the project directory is writable and has free disk space, then run the command again.",
  },
  {
    code: "RELKIT_BUILD_FAILED",
    title: "Build failed",
    happened: "`relkit build` stopped because of an error while building your app.",
    fix: "Read the message above, run `relkit check` to see project errors, fix them and run `relkit build` again.",
  },
  {
    code: "RELKIT_BUILD_USAGE",
    title: "Invalid relkit build arguments",
    happened:
      "`relkit build` received an option it does not accept, an option without its value, or a port outside 0 to 65535.",
    fix: "Run `relkit build --help` to see the accepted options, then run the command again.",
  },
  {
    code: "RELKIT_CACHE_USAGE",
    title: "Invalid relkit cache arguments",
    happened: "`relkit cache` received a subcommand other than `clear`.",
    fix: "Run `relkit cache clear` to delete `.relkit/cache`, or `relkit cache --help` for the options.",
  },
  {
    code: "RELKIT_CANDIDATE_ACTIVATION_MISMATCH",
    title: "Reloaded app does not match the build",
    happened:
      "During `relkit dev`, the reloaded app reported a different set of active features than the build RelKit produced.",
    fix: "Stop `relkit dev` and start it again. If this keeps happening, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_CANDIDATE_API_VERSION_UNSUPPORTED",
    title: "Reloaded app uses an unsupported internal API",
    happened:
      "During `relkit dev`, the reloaded app did not expose the internal health endpoint this CLI expects, usually because RelKit packages are on different versions.",
    fix: "Put all `@relkit/*` packages on the same version, install the project's dependencies again, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_CANDIDATE_ENVIRONMENT_NOT_READY",
    title: "The application's environment is not valid",
    happened:
      "The application started under `relkit dev`, but an environment variable it needs is missing or not valid.",
    fix: "Run `relkit env check` to see which variables are missing or invalid, fix them, then start `relkit dev` again, or save a file when it still runs.",
  },
  {
    code: "RELKIT_CANDIDATE_GENERATION_MISMATCH",
    title: "Reloaded app reported the wrong version",
    happened:
      "During `relkit dev`, the health check answered for a different version of your app than the one RelKit started.",
    fix: "Make sure no other process is using the same port, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_CANDIDATE_GENERATOR_VERSION_UNSUPPORTED",
    title: "Reloaded app was built by a different RelKit version",
    happened:
      "During `relkit dev`, the reloaded app's manifest was generated by a RelKit version this CLI does not support.",
    fix: "Put all `@relkit/*` packages on the same version, install the project's dependencies again, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_CANDIDATE_GRAPH_HASH_MISMATCH",
    title: "Reloaded app does not match its graph",
    happened:
      "During `relkit dev`, the reloaded app reported an application graph that differs from the one RelKit built.",
    fix: "Stop `relkit dev`, delete `.relkit/generated`, and start `relkit dev` again.",
  },
  {
    code: "RELKIT_CANDIDATE_GRAPH_VERSION_UNSUPPORTED",
    title: "Reloaded app uses an unsupported graph version",
    happened:
      "During `relkit dev`, the reloaded app reported a graph format version this CLI does not support.",
    fix: "Put all `@relkit/*` packages on the same version, install the project's dependencies again, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_CANDIDATE_HEALTH_TIMEOUT",
    title: "The application did not become ready in time",
    happened:
      "The application did not pass its health checks before the time limit of `relkit dev`. A version that was already serving keeps serving.",
    fix: "Look for startup code that waits, such as a connection or an `await` outside of a function, then start `relkit dev` again, or save a file when it still runs.",
  },
  {
    code: "RELKIT_CANDIDATE_MANIFEST_VERSION_UNSUPPORTED",
    title: "Reloaded app uses an unsupported manifest version",
    happened:
      "During `relkit dev`, the reloaded app reported a runtime manifest version this CLI does not support.",
    fix: "Put all `@relkit/*` packages on the same version, install the project's dependencies again, then restart `relkit dev`.",
  },
  {
    code: "RELKIT_CANDIDATE_PROVIDER_NOT_READY",
    title: "A provider of the application did not start",
    happened:
      "The application started under `relkit dev`, but a provider it depends on, such as a database, is not ready.",
    fix: "Make sure the service of the provider is running (`docker compose ps` lists the ones in `compose.yaml`), then start `relkit dev` again, or save a file when it still runs.",
  },
  {
    code: "RELKIT_CANDIDATE_RESPONSE_INVALID",
    title: "Reloaded app returned an invalid health response",
    happened:
      "During `relkit dev`, the reloaded app answered its health check with a response RelKit could not read.",
    fix: "Make sure your app does not override RelKit's internal routes, then restart `relkit dev`. If it persists, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_CHECK_FAILED",
    title: "Project check failed",
    happened: "`relkit check` stopped because of an error while analyzing your project.",
    fix: "Read the message above, fix the file it names, then run the command again.",
  },
  {
    code: "RELKIT_CHECK_USAGE",
    title: "Invalid relkit check arguments",
    happened:
      "`relkit check` received an option it does not accept, an option without its value, or a port outside 0 to 65535.",
    fix: "Run `relkit check --help` to see the accepted options, then run the command again.",
  },
  {
    code: "RELKIT_CLIENT_CONTRACT_DRIFT",
    title: "Generated client is out of date",
    happened:
      "`relkit client check` found that the generated client no longer matches the server's current client contract.",
    fix: "Run `relkit client pull <baseUrl> --out <directory>` to update the client, then build the frontend again.",
  },
  {
    code: "RELKIT_CLIENT_CONTRACT_INVALID",
    title: "Client contract is invalid",
    happened:
      "The client contract downloaded from the server is not valid JSON, or its hash, procedures or errors are malformed.",
    fix: "Make sure `<baseUrl>` points at a RelKit server, rebuild the server with `relkit build`, then run `relkit client pull` again.",
  },
  {
    code: "RELKIT_CLIENT_CONTRACT_MISSING",
    title: "No client contract in the output directory",
    happened: "`relkit client check` found no generated client contract in the given directory.",
    fix: "Run `relkit client pull <baseUrl> --out <directory>` first, then run `relkit client check` again.",
  },
  {
    code: "RELKIT_CLIENT_CONTRACT_TOO_LARGE",
    title: "Client contract is too large",
    happened:
      "The client contract returned by the server is larger than the download limit `relkit client pull` accepts.",
    fix: "Make sure `<baseUrl>` points at the RelKit server and not a proxy or other page, then try again.",
  },
  {
    code: "RELKIT_CLIENT_PROTOCOL_UNSUPPORTED",
    title: "Client contract version is not supported",
    happened:
      "The server returned a client contract with a protocol or version this CLI does not support.",
    fix: "Put the server and CLI on the same RelKit version, rebuild the server with `relkit build`, then run `relkit client pull` again.",
  },
  {
    code: "RELKIT_CLIENT_PULL_FAILED",
    title: "Client contract download failed",
    happened:
      "The server did not answer the client contract request, or answered with an HTTP error status.",
    fix: "Make sure the server is running at `<baseUrl>` and reachable, and set `RELKIT_CLIENT_PULL_TOKEN` if it requires one, then try again.",
  },
  {
    code: "RELKIT_CLIENT_URL_INVALID",
    title: "Client base URL is not an HTTP URL",
    happened: "`relkit client pull` needs an `http://` or `https://` base URL for the server.",
    fix: "Pass a full URL such as `http://localhost:3000`, then run the command again.",
  },
  {
    code: "RELKIT_CLIENT_USAGE",
    title: "Invalid relkit client arguments",
    happened:
      "`relkit client` received an unknown subcommand or option, or is missing the base URL or `--out` directory.",
    fix: "Run `relkit client pull <baseUrl> --out <directory>` or `relkit client check <baseUrl> --out <directory>`.",
  },
  {
    code: "RELKIT_CLI_CANCELLED",
    title: "Command menu was cancelled",
    happened: "You closed the interactive `relkit` menu before choosing a command.",
    fix: "Run `relkit` again to open the menu, or run a command directly, such as `relkit dev`.",
  },
  {
    code: "RELKIT_CLI_CLEANUP_FAILED",
    title: "Cleanup failed after the command finished",
    happened:
      "The command finished, but RelKit could not release one or more resources afterwards, such as a temporary file or child process.",
    fix: "Check for leftover processes or files named in the message and remove them. If this keeps happening, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_CLI_USAGE",
    title: "Invalid relkit arguments",
    happened:
      "The `relkit` command line could not be parsed, for example `--help` and `--version` were both passed or an option was malformed.",
    fix: "Run `relkit --help` to see the commands and options, then run the command again.",
  },
  {
    code: "RELKIT_COMMAND_UNAVAILABLE",
    title: "Command is not implemented",
    happened: "`relkit` knows this command, but the installed `@relkit/cli` has no implementation.",
    fix: "Run `relkit --help` to see the available commands, and check that `@relkit/cli` is up to date.",
  },
  {
    code: "RELKIT_CREATE_API_UNAVAILABLE",
    title: "Project generator could not be loaded",
    happened:
      "`relkit create` could not load the `create-relkit` package it uses to generate projects.",
    fix: "Reinstall the CLI, or create the project with `npm create relkit`, `pnpm create relkit` or `bun create relkit` instead.",
  },
  {
    code: "RELKIT_CREATE_CANCELLED",
    title: "Project creation was cancelled",
    happened:
      "You cancelled project creation before it finished, so the new project was not created.",
    fix: "Run the create command again when you are ready.",
  },
  {
    code: "RELKIT_CREATE_CLI_UNAVAILABLE",
    title: "RelKit CLI missing in the new project",
    happened:
      "The project was generated, but `node_modules/.bin/relkit` was not found, so RelKit could not run its first project check.",
    fix: "Install the new project's dependencies, then run its `check` script (`npm run check`, `pnpm run check` or `bun run check`).",
  },
  {
    code: "RELKIT_CREATE_DESTINATION_EXISTS",
    title: "Destination directory already exists",
    happened: "The directory you chose for the new project already exists.",
    fix: "Choose a new directory name, or pass `--force-empty-directory` if the existing directory is empty.",
  },
  {
    code: "RELKIT_CREATE_DESTINATION_INVALID",
    title: "Destination path is invalid",
    happened:
      "The destination for the new project is not a valid local path, is not a directory, or could not be read.",
    fix: "Choose a destination path whose parent folders exist and are directories you can read.",
  },
  {
    code: "RELKIT_CREATE_DESTINATION_NOT_EMPTY",
    title: "Destination directory is not empty",
    happened: "The directory you chose for the new project already contains files.",
    fix: "Choose a directory that does not exist yet, or empty this one first.",
  },
  {
    code: "RELKIT_CREATE_DESTINATION_UNSAFE",
    title: "Destination path is unsafe",
    happened:
      "The destination is a symbolic link, the current directory, a filesystem root or another broad directory that RelKit will not write a project into.",
    fix: "Choose a new, specific directory for the project, such as `./my-app`.",
  },
  {
    code: "RELKIT_CREATE_FAILED",
    title: "Project creation failed",
    happened:
      "Generating the new project stopped because of an error, and RelKit removed the files it had written.",
    fix: "Read the message above, fix the cause (often disk space, permissions or network), then run the create command again.",
  },
  {
    code: "RELKIT_CREATE_NAME_INVALID",
    title: "Project name is not a valid package name",
    happened: "The project name must be a valid npm package name.",
    fix: "Use lowercase letters, digits and dashes, such as `my-app`, then run the command again.",
  },
  {
    code: "RELKIT_CREATE_TEMPLATE_INVALID",
    title: "Project template is invalid",
    happened:
      "The selected project template is missing a file, lacks a placeholder RelKit fills in or contains an entry RelKit cannot copy.",
    fix: "Reinstall `create-relkit` with the latest version and try again. If it persists, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_CREATE_TEMPLATE_MISSING",
    title: "Project template not found",
    happened: "The template you selected is not included in this version of `create-relkit`.",
    fix: "Run the create command with `--help` to see the available templates, or update `create-relkit` and try again.",
  },
  {
    code: "RELKIT_CREATE_UNTESTED",
    title: "Project combination has not been tested",
    happened:
      "The template and options you chose have not been tested with this RelKit release on your runtime. Before each release, CI creates every template with its examples on Bun, starts 20 newly created projects of it and restarts one of them 20 times; a template is tested on Bun when every start responded within 30 seconds. CI also creates every template with npm on Node 22 and 24 with no Bun installed; a template is tested on that Node major version when its tests, `check`, `typecheck` and Node build passed, and its built server answered the liveness check, which does not need the template's Redis or Postgres. The creator compares your choice with those results for your RelKit release and your Bun major and minor version or your Node major version, so Bun 1.4.6 counts as tested when CI tested Bun 1.4.5. You see this warning for a template that failed or was not measured for your release and runtime (RelKit 1.0.0 tested only `minimal`, on Bun), for `--no-examples`, and when your Bun minor version differs from the one CI tested, older or newer. Interactive creation marks untested templates in its list. Creation continues unless you passed `--strict`, which stops before writing any file, exits with status 2 and lists the tested combinations.",
    fix: "Pick a tested combination listed in the message, or continue without `--strict` and run the new project's `check` and `dev` scripts; most untested combinations work. If something fails, use the Bun version in the generated `package.json` `packageManager` field and report the warning line on the RelKit issue tracker.",
  },
  {
    code: "RELKIT_CREATE_USAGE",
    title: "Invalid create arguments",
    happened:
      "The create command received an unknown option, an invalid value or an option without its value.",
    fix: "Run the create command with `--help` to see the accepted options, then run it again.",
  },
  {
    code: "RELKIT_DB_CONFIG",
    title: "Invalid database migration configuration",
    happened:
      "`relkit db migrate` received invalid arguments, or could not use the application's `database` entry or its database service.",
    fix: "Run `relkit db migrate create | up | down | status` from the application root, with a `database` entry in `defineApp` and a service declared with `defineDatabase`; pass `--database <service>` when there are several.",
  },
  {
    code: "RELKIT_DB_DEPENDENCY",
    title: "A database package is not installed",
    happened:
      "RelKit needs a package the application does not have: the driver package of its database entry, such as `@relkit/postgres`.",
    fix: "Add the package the message names to the application's dependencies, then run the command again.",
    commands: ["db", "auth"],
  },
  {
    code: "RELKIT_DB_DEPENDENCY_VERSION",
    title: "An installed package does not fit this version of RelKit",
    happened:
      "The package is installed, but the version in `node_modules` lacks a part RelKit loads. RelKit's own packages work together when they have the same version.",
    fix: "Update the package the message names, and give every `@relkit/*` package the version of `relkit`. Then run the command again.",
  },
  {
    code: "RELKIT_DB_HISTORY",
    title: "Migration history is missing or unreadable",
    happened:
      "`relkit db migrate` found a migration file that does not load or exports no migration class, or a snapshot that is not JSON.",
    fix: "Restore the file from version control, or delete a migration that was never applied and write it again with `relkit db migrate create`. Never edit a migration that has been applied.",
  },
  {
    code: "RELKIT_DB_MIGRATE_FAILED",
    title: "Database migration failed",
    happened:
      "A migration, or the connection to the database, failed. RelKit did not retry it. The message says what was applied, and the cause is the error of the database.",
    fix: "Check your database connection settings and the failing migration, fix them, then run the command again.",
  },
  {
    code: "RELKIT_DEV_COMPILE_FAILED",
    title: "Project has errors at dev startup",
    happened: "`relkit dev` checked your project before starting it and found errors.",
    fix: "Fix the errors listed above, then run `relkit dev` again.",
  },
  {
    code: "RELKIT_DEV_USAGE",
    title: "Invalid relkit dev arguments",
    happened:
      "`relkit dev` received an option it does not accept, an option without its value, or an invalid `--port`, `--local` or `--log-level` value.",
    fix: "Run `relkit dev --help` to see the accepted options, then run the command again.",
  },
  {
    code: "RELKIT_DOCTOR_FAILED",
    title: "relkit doctor could not finish",
    happened: "`relkit doctor` stopped because of an unexpected error while inspecting your setup.",
    fix: "Read the message above, fix the cause, then run `relkit doctor` again.",
  },
  {
    code: "RELKIT_DOCTOR_USAGE",
    title: "Invalid relkit doctor arguments",
    happened:
      "`relkit doctor` received an unknown option, an option without its value, an invalid port or the retired `--inspector-port` option.",
    fix: "Run `relkit doctor --help` to see the accepted options. Set the inspector port with `inspector.connection.port` in `relkit.config.ts`.",
  },
  {
    code: "RELKIT_DRAIN_STATE_INVALID",
    title: "Previous app version could not be stopped",
    happened:
      "During `relkit dev`, RelKit tried to stop the previous version of your app after a reload, but it was no longer tracking that version.",
    fix: "Restart `relkit dev`. If this keeps happening, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_DRAIN_TOKEN_MISMATCH",
    title: "Reload targeted the wrong app version",
    happened:
      "During `relkit dev`, a request to stop the previous version of your app did not match the version currently running.",
    fix: "Restart `relkit dev`. If this keeps happening, report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_ENVIRONMENT_INVALID",
    title: "Environment variables are not valid",
    happened:
      "One or more environment variables are missing or do not match your environment definition. A built server does not start without them.",
    fix: "Run `relkit env check` to see which variables are wrong, set them, then start the server again.",
  },
  {
    code: "RELKIT_ENV_FAILED",
    title: "relkit env could not finish",
    happened: "`relkit env` stopped because of an unexpected error while reading your environment.",
    fix: "Read the message above, fix the cause, then run the `relkit env` command again.",
  },
  {
    code: "RELKIT_ENV_INVALID",
    title: "Environment module has no definition",
    happened:
      "Your environment file loaded, but it does not export an environment definition RelKit can read.",
    fix: "Export the environment definition from `src/platform/env.ts`, then run the command again.",
  },
  {
    code: "RELKIT_ENV_NOT_FOUND",
    title: "Environment file not found",
    happened: "RelKit could not find your environment file at `src/platform/env.ts`.",
    fix: "Create `src/platform/env.ts`, or run the command from your project root.",
  },
  {
    code: "RELKIT_ENV_UNKNOWN",
    title: "Unknown environment variable",
    happened:
      "The variable you passed to `relkit env explain` is not declared in your environment definition.",
    fix: "Run `relkit env list` to see the declared variables, then try again with one of those names.",
  },
  {
    code: "RELKIT_ENV_USAGE",
    title: "Invalid relkit env arguments",
    happened:
      "`relkit env` received an unknown subcommand or option, more than one variable name, or an option that only `env example` accepts.",
    fix: "Run `relkit env --help` to see the accepted subcommands and options, then run the command again.",
  },
  {
    code: "RELKIT_GRAPH_FAILED",
    title: "relkit graph could not finish",
    happened: "`relkit graph` stopped because of an unexpected error while reading a graph.",
    fix: "Read the message above, fix the cause, then run the `relkit graph` command again.",
  },
  {
    code: "RELKIT_GRAPH_HASH_INVALID",
    title: "Expected graph hash has the wrong format",
    happened:
      "The value passed to `--hash` is not in the form `sha256:` followed by 64 lowercase hex characters.",
    fix: "Copy the hash exactly as `relkit graph print` shows it, then run the command again.",
  },
  {
    code: "RELKIT_GRAPH_HASH_MISMATCH",
    title: "Graph hash does not match",
    happened: "The graph's calculated hash differs from the one you passed with `--hash`.",
    fix: "Run `relkit check` to regenerate the graph, or update the expected hash if the change is intended.",
  },
  {
    code: "RELKIT_GRAPH_INVALID",
    title: "Application graph is invalid",
    happened:
      "The application graph file is not valid JSON or does not have the shape RelKit expects.",
    fix: "Run `relkit check` to regenerate the graph, then run the command again.",
  },
  {
    code: "RELKIT_GRAPH_NOT_FOUND",
    title: "Application graph file not found",
    happened: "RelKit could not find the graph file at the path in the message.",
    fix: "`relkit check` writes the graph only when it passes: run it and fix the errors it reports (when the last check failed, the message names the first one), or pass the correct path to `relkit graph`.",
  },
  {
    code: "RELKIT_GRAPH_USAGE",
    title: "Invalid relkit graph arguments",
    happened:
      "`relkit graph` received an unknown subcommand or option, an option without its value, or the wrong number of paths.",
    fix: "Run `relkit graph print|check|diff [paths]`, giving two paths to `diff`, or see `relkit graph --help`.",
  },
  {
    code: "RELKIT_GRAPH_VERSION_UNSUPPORTED",
    title: "Application graph version is not supported",
    happened:
      "The application graph was generated in a format version this RelKit version does not support.",
    fix: "Put all `@relkit/*` packages on the same version, then run `relkit check` or `relkit build` to regenerate it.",
  },
  {
    code: "RELKIT_INSPECTOR_CLEANUP_FAILED",
    title: "Inspector could not clean up",
    happened:
      "The Inspector stopped a part of itself, such as its interface or its history file, and that part did not close cleanly. Your data is not changed.",
    fix: "No change is needed when it happens once. If an Inspector process stays behind, stop it before you start another.",
  },
  {
    code: "RELKIT_INSPECTOR_CONTAINER",
    title: "Inspector container is not set up correctly",
    happened:
      "The Inspector container needs a user that is not root, a read-only mount for the connection folder and a writable mount for the history. The message names the one that is missing.",
    fix: "Correct the mount, the user or the option in the message, then start the container again.",
  },
  {
    code: "RELKIT_INSPECTOR_FAILED",
    title: "Inspector stopped",
    happened: "The Inspector stopped because of an error. The message names the step that failed.",
    fix: "Check the options of the command, and that your user can read `.relkit/connections` and write `.relkit/observability`. Then start the Inspector again.",
  },
  {
    code: "RELKIT_INSPECTOR_HISTORY_UNAVAILABLE",
    title: "Inspector runs without history",
    happened:
      "The Inspector could not open or use the history of the project, often because another Inspector holds it. Live data still shows, and existing history is kept.",
    fix: "Stop the other Inspector, or pass `--history-directory` with a folder of its own.",
  },
  {
    code: "RELKIT_INSPECTOR_INVALID",
    title: "Inspector package is broken",
    happened:
      "`@relkit/inspector` is installed, but its `package.json` does not declare the `relkit-inspector` command, or the files of its interface are missing.",
    fix: "Reinstall `@relkit/inspector` as a development dependency of the project, then run `relkit inspector` again.",
  },
  {
    code: "RELKIT_INSPECTOR_MISSING",
    title: "Inspector is not installed",
    happened:
      "`relkit inspector` needs `@relkit/inspector`, which is not installed in this project.",
    fix: "Run `relkit add inspector` to install and enable it, then run `relkit inspector` again.",
  },
  {
    code: "RELKIT_INSPECTOR_NODE_REQUIRED",
    title: "Inspector needs Node.js",
    happened:
      "The interface of the Inspector runs on Node.js, and no supported version was found on the `PATH`. Under `bun --bun`, `node` is an alias of Bun.",
    fix: "Install a supported Node.js, or run the Inspector without `--bun`, then start it again.",
  },
  {
    code: "RELKIT_INSPECTOR_NOT_CONNECTED",
    title: "Inspector has no session to show",
    happened:
      "The `relkit dev` session the Inspector showed stopped answering, or several sessions run and it cannot choose one.",
    fix: "Start `relkit dev` again, or pass `--connection-file` to choose a session.",
  },
  {
    code: "RELKIT_INSPECTOR_UI_FAILED",
    title: "Inspector interface stopped",
    happened:
      "The process that serves the interface of the Inspector did not start, did not answer or ended by itself.",
    fix: "Read what it printed before the message, then start the Inspector again. Reinstall `@relkit/inspector` if it fails every time.",
  },
  {
    code: "RELKIT_INSPECTOR_USAGE",
    title: "Invalid relkit inspector arguments",
    happened:
      "`relkit inspector` received an option it does not have, an option twice or without its value, or a value that is not valid.",
    fix: "Run `relkit inspector --help` to see the accepted options, then run the command again.",
  },
  {
    code: "RELKIT_INTERNAL_ERROR",
    title: "Unexpected internal error",
    happened: "RelKit hit an error it did not expect and could not classify.",
    fix: "Report this on the RelKit issue tracker with the full output.",
  },
  {
    code: "RELKIT_INTERRUPTED",
    title: "Command was interrupted",
    happened:
      "The command stopped because it received a signal. A terminal shows `Stopped.`, and `--json` reports this code.",
    fix: "Run the command again when you are ready. If you did not stop it, check what sent the signal.",
  },
  {
    code: "RELKIT_JOBS_FAILED",
    title: "relkit jobs could not finish",
    happened: "`relkit jobs` stopped because of an unexpected error.",
    fix: "Read the message above, fix the cause, then run the `relkit jobs` command again.",
  },
  {
    code: "RELKIT_JOBS_INPUT_INVALID",
    title: "Job input file is not JSON",
    happened:
      "The file given to `--input-file` or `--definition-file` could be read, but it does not hold valid JSON. Nothing was sent to the server.",
    fix: "Correct the JSON at the place in the message, then run the `relkit jobs` command again.",
  },
  {
    code: "RELKIT_JOBS_REQUEST_FAILED",
    title: "Jobs request to the server failed",
    happened:
      "The running server rejected the jobs request, returned an unexpected response, or has no job with that name.",
    fix: "Make sure your app is running with `relkit dev` and the job name is correct, then try again.",
  },
  {
    code: "RELKIT_JOBS_USAGE",
    title: "Invalid relkit jobs arguments",
    happened:
      "`relkit jobs` received an unknown subcommand or option, or the `PORT` environment variable is not a valid port.",
    fix: "Run `relkit jobs --help` to see the accepted subcommands and options, and check `PORT` if you set it.",
  },
  {
    code: "RELKIT_JOB_CONTROL_UNKNOWN",
    title: "Job control result is unknown",
    happened:
      "RelKit sent a control request, such as cancel, for a job, but could not confirm whether the jobs provider applied it.",
    fix: "Check the job's state in your jobs provider's dashboard before sending the request again.",
  },
  {
    code: "RELKIT_JOB_SUBMISSION_UNKNOWN",
    title: "Job submission result is unknown",
    happened:
      "RelKit sent a job to the jobs provider but could not confirm whether it was accepted, for example because the request timed out.",
    fix: "Retry with the same operation ID and idempotency key so the job is not started twice.",
  },
  {
    code: "RELKIT_LAYOUT_ACTIVE_DEV",
    title: "Dev server is running during layout migration",
    happened: "`relkit migrate layout` found a `relkit dev` process running for this project.",
    fix: "Stop the dev process named in the message, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_CHECK_FAILED",
    title: "Project check failed during layout migration",
    happened:
      "`relkit migrate layout` checked a copy of your project before and after moving files, and the check failed.",
    fix: "Run `relkit check` and fix the reported errors, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_CONCURRENT_EDIT",
    title: "Files changed during layout migration",
    happened:
      "Source files changed while `relkit migrate layout` was running, so it stopped before writing.",
    fix: "Finish your edits, then run `relkit migrate layout` again to preview a fresh plan.",
  },
  {
    code: "RELKIT_LAYOUT_CONFLICT",
    title: "Layout migration has conflicts",
    happened: "`relkit migrate layout` found files it cannot move without conflicts.",
    fix: "Resolve each conflict listed in the message by hand, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_CONTRACT_CHANGED",
    title: "Layout migration would change app behavior",
    happened:
      "Moving the files would change your app's public contracts, so `relkit migrate layout` stopped.",
    fix: "Run `relkit migrate layout` without `--write` to review the plan, adjust the files it names, then try again.",
  },
  {
    code: "RELKIT_LAYOUT_DESTINATION_EXISTS",
    title: "Layout migration target already exists",
    happened: "`relkit migrate layout` wants to move a file to a path that already exists.",
    fix: "Rename or remove the file at the path in the message, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_DIRTY",
    title: "Files to migrate have uncommitted changes",
    happened:
      "A tracked file that `relkit migrate layout` needs to move has uncommitted changes in Git.",
    fix: "Commit or stash your changes, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_FAILED",
    title: "Layout migration failed",
    happened: "`relkit migrate layout` stopped because of an unexpected error.",
    fix: "Read the message above, fix the cause, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_GIT_UNAVAILABLE",
    title: "Git status could not be read",
    happened:
      "`relkit migrate layout` needs Git to check for uncommitted changes, and the Git command failed.",
    fix: "Make sure `git` is installed and works in the project directory, then run the command again.",
  },
  {
    code: "RELKIT_LAYOUT_INVALID_PROJECT",
    title: "Not a RelKit project",
    happened:
      "`relkit migrate layout` needs both `package.json` and `relkit.config.ts` in the project root.",
    fix: "Run the command from your project root, or pass `--project-root <path>`.",
  },
  {
    code: "RELKIT_LAYOUT_PROCESS_INSPECTION_UNAVAILABLE",
    title: "Running processes could not be checked",
    happened:
      "`relkit migrate layout` could not list running processes to make sure `relkit dev` is not running.",
    fix: "Make sure no `relkit dev` process is running for this project, check that `ps` is available, then try again.",
  },
  {
    code: "RELKIT_LAYOUT_RECEIPT_INVALID",
    title: "Layout migration record is invalid",
    happened:
      "The migration record passed to `--rollback` does not belong to this project or describes changes RelKit will not apply.",
    fix: "Pass the record path printed by the migration you want to undo, from the same project, or restore the files with Git.",
  },
  {
    code: "RELKIT_LAYOUT_RECOVERY_CONFLICT",
    title: "Rollback kept a later edit",
    happened:
      "While undoing the layout migration, RelKit found a file you edited afterwards and kept your edit instead of overwriting it.",
    fix: "Review the file named in the message and merge the changes by hand.",
  },
  {
    code: "RELKIT_LAYOUT_TYPECHECK_FAILED",
    title: "Type check failed during layout migration",
    happened:
      "The migrated copy of your project failed type checking, or type checking could not run, so no files were changed.",
    fix: "Run the project's `typecheck` script (`npm run typecheck`, `pnpm run typecheck` or `bun run typecheck`), fix the errors, then run `relkit migrate layout` again.",
  },
  {
    code: "RELKIT_LAYOUT_USAGE",
    title: "Invalid relkit migrate arguments",
    happened:
      "`relkit migrate` received an unknown subcommand or option, an option without its value, or both `--write` and `--rollback`.",
    fix: "Run `relkit migrate layout` with `--write` or `--rollback <path>`, not both.",
  },
  {
    code: "RELKIT_PDF_BLOCK_REGISTRY_UNREACHABLE",
    title: "The pdfcn block could not be read",
    happened:
      "`relkit add pdf-block` reads the block and the items it needs from the pdfcn repository at the commit this RelKit release records. A request failed, or the answer was not a registry item, so nothing was written or installed.",
    fix: "Check that the machine can reach `raw.githubusercontent.com`, then run `relkit add pdf-block` again.",
  },
  {
    code: "RELKIT_RUNTIME_INTEGRATION_PLAN_VERSION_UNSUPPORTED",
    title: "Runtime integration plan version is not supported",
    happened:
      "The generated runtime integration plan uses a format version this RelKit version does not support.",
    fix: "Put all `@relkit/*` packages on the same version, then run `relkit check` to regenerate it.",
  },
  {
    code: "RELKIT_SERVICE_LAYOUT",
    title: "Service files are in the wrong place",
    happened:
      "A service is in a location RelKit does not support, such as a nested or duplicate service, mixed layouts or an invalid service directory name.",
    fix: "Move the file named in the message to `src/services/<service>/service.ts`, or run `relkit migrate layout` to preview the fix.",
  },
  {
    code: "RELKIT_START_USAGE",
    title: "Invalid relkit start arguments",
    happened:
      "`relkit start` received an option it does not accept, an option without its value, or a port outside 0 to 65535.",
    fix: "Run `relkit start --help` to see the accepted options, then run the command again.",
  },
  {
    code: "RELKIT_TASK_RUNTIME_UNAVAILABLE",
    title: "Task-backed jobs are not supported yet",
    happened:
      "Your app defines task-backed jobs, and the runtime that runs them is not available in this RelKit version.",
    fix: "Run these jobs through a jobs integration such as `@relkit/inngest` or `@relkit/trigger`, or remove them, then build again.",
  },
] as const satisfies readonly DiagnosticCodeEntry[];
