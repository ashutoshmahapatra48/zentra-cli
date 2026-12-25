# Build Phase 1 of Zentra — AI Coding CLI

## Objective

Build the foundation of Zentra, a production-oriented AI coding CLI, conceptually similar to Claude Code or OpenAI Codex, using Node.js and TypeScript.

The long-term objective is to develop a modular, extensible AI coding agent capable of interacting with codebases, executing tools, managing context, and supporting multiple LLM providers.

However, this phase should focus exclusively on building a reliable interactive CLI with OpenAI integration, streaming responses, conversation management, and local session persistence.

Do not implement advanced agent functionality yet.

## 1. Technology Stack

Use the following technologies:

- Node.js 22+

- TypeScript with strict mode enabled

- ES modules (ESM)

- npm for package management

- OpenAI official Node.js SDK

- OpenAI Responses API

- Commander.js for CLI argument parsing

- Native Node.js readline for interactive input

- Chalk for terminal formatting

- Ora for loading indicators where appropriate

- Zod for runtime configuration and data validation

- Pino for centralized, structured diagnostic logging

- Vitest for testing

- ESLint and Prettier for coding standards

- JSONL for conversation persistence

Prefer native Node.js APIs wherever practical. Avoid unnecessary third-party dependencies.

## 2. Project Architecture

Follow a modular, feature-oriented architecture with clear separation of concerns.

Use the following structure as a starting point, and adjust it only where architecturally justified.

```text
zentra-cli/
├── src/
│   ├── cli/
│   │   ├── index.ts
│   │   ├── interactive.ts
│   │   ├── commands.ts
│   │   └── renderer.ts
│   │
│   ├── core/
│   │   ├── conversation/
│   │   │   ├── conversation.service.ts
│   │   │   └── conversation.types.ts
│   │   │
│   │   └── session/
│   │       ├── session.service.ts
│   │       └── session.types.ts
│   │
│   ├── providers/
│   │   ├── provider.interface.ts
│   │   └── openai/
│   │       ├── openai.provider.ts
│   │       └── openai.client.ts
│   │
│   ├── storage/
│   │   ├── session-store.interface.ts
│   │   └── jsonl-session.store.ts
│   │
│   ├── config/
│   │   ├── config.ts
│   │   ├── config.schema.ts
│   │   └── paths.ts
│   │
│   ├── errors/
│   │   ├── app-error.ts
│   │   ├── error-codes.ts
│   │   └── error-handler.ts
│   │
│   ├── logger/
│   │   └── logger.ts
│   │
│   ├── prompts/
│   │   └── system.prompt.ts
│   │
│   ├── utils/
│   │
│   └── index.ts
│
├── tests/
│   ├── unit/
│   └── integration/
│
├── .env.example
├── .gitignore
├── .prettierrc
├── eslint.config.js
├── tsconfig.json
├── vitest.config.ts
├── package.json
└── README.md
```

Follow these architecture principles:

- Keep the CLI presentation layer independent of business logic.

- Keep OpenAI-specific logic inside the OpenAI provider.

- The conversation service must depend on a provider interface, not directly on the OpenAI SDK.

- Keep persistence behind a session storage interface.

- Use constructor or function-based dependency injection where appropriate.

- Avoid circular dependencies.

- Avoid unnecessary abstractions, singleton classes, design patterns, and empty modules.

- Do not create placeholder modules for future features.

## 3. CLI Requirements

Configure the application as a globally installable npm CLI with the executable and project package name `zentra`.

It should support:

```bash
zentra
zentra --help
zentra --version
zentra --debug
zentra --model <model>
zentra --continue
zentra --resume <session-id>
zentra history
```

The default command should start an interactive conversation.

Example terminal experience:

```text
Zentra Coding Assistant

Model: configured-model
Project: /Users/developer/projects/backend

> Explain the Node.js event loop.

Assistant:
[Stream the response here]

> What is the difference between microtasks and macrotasks?

Assistant:
[Stream the response here]

>
```

Support these interactive commands:

- `/help` — Display available commands.

- `/new` — Start a new conversation.

- `/clear` — Clear the terminal display without deleting conversation history.

- `/history` — List available sessions for the current project.

- `/exit` — Gracefully exit the application.

Handle empty input, unknown commands, EOF, and keyboard interrupts gracefully.

Pressing Ctrl+C during model generation should cancel the current request and return control to the user without corrupting the session.

Ensure the CLI works after compilation using `npm link`.

Do not reproduce the exact visual interface or branding of an existing coding CLI. Create a simple, original terminal experience.

## 4. OpenAI Integration

Use the official OpenAI Node.js SDK and the Responses API.

Implement a provider interface that exposes a provider-independent streaming conversation method.

Responsibilities of the provider include:

- Initialize the API client.

- Convert internal conversation messages into the appropriate API input format.

- Send system instructions and conversation context.

- Stream text deltas.

- Return completion metadata and token usage when available.

- Support cancellation through AbortSignal.

- Normalize provider-specific errors into application-level errors.

Verify the correct Responses API request and streaming event formats against the installed SDK and official documentation.

Do not expose OpenAI SDK-specific response types throughout the application.

The model should be configurable rather than hardcoded into the provider.

Do not rely exclusively on previous_response_id for maintaining conversation context. Local history must be sufficient to reconstruct a conversation after restarting the CLI.

Do not implement function calling or tool execution in this phase.

## 5. Conversation Management

Implement a conversation service responsible for:

- Maintaining the active conversation.

- Preparing messages for the LLM.

- Processing user input.

- Coordinating streaming responses.

- Maintaining conversation context across multiple turns.

- Persisting completed messages and response metadata.

- Resuming previously stored conversations.

Use strongly typed internal message structures.

A conversation message should contain at least:

```typescript
interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}
```

Keep stored conversation history separate from the context sent to the LLM.

For Phase 1, use completed conversation turns as context, with a configurable safety limit to avoid uncontrolled context growth.

If the limit is reached, retain the latest complete turns and notify the user. Do not delete older events from storage.

Do not implement embeddings, RAG, automatic summarization, or semantic retrieval yet.

## 6. Session Storage

Use JSONL as the source of truth for session history.

Do not use SQLite, PostgreSQL, MongoDB, or any external database.

Create a global application directory using the operating system's home directory.

```text
~/.zentra/
├── config.json
├── sessions/
│   └── YYYY/
│       └── MM/
│           └── DD/
│               └── session-<uuid>.jsonl
└── logs/                       # Created only in debug-file mode
    └── debug-<session-id>.log
```

Use cross-platform Node.js path utilities.

Each session should have a unique ID and be associated with the working directory or discovered Git repository root.

Design session persistence using append-only, versioned events.

Example:

```jsonl
{"version":1,"type":"session.created","sessionId":"abc123","timestamp":"...","payload":{"cwd":"/projects/backend","model":"configured-model"}}
{"version":1,"type":"message.user","sessionId":"abc123","timestamp":"...","payload":{"id":"msg-1","content":"Explain this concept"}}
{"version":1,"type":"message.assistant","sessionId":"abc123","timestamp":"...","payload":{"id":"msg-2","content":"Here is the explanation..."}}
{"version":1,"type":"response.completed","sessionId":"abc123","timestamp":"...","payload":{"usage":{"inputTokens":100,"outputTokens":200}}}
```

Use TypeScript discriminated unions and runtime validation for session events.

Session storage must support:

- Creating sessions.

- Appending events.

- Loading and replaying session events.

- Listing sessions.

- Filtering sessions by project.

- Finding the latest session.

- Resuming an existing session.

Generate a simple session title from the first user message. Do not make an additional LLM request for title generation.

Serialize writes within each session.

Prevent simultaneous writers from corrupting the same session, using a documented single-writer policy or equivalent protection.

Handle partially written final JSONL records after an unexpected shutdown. Do not silently ignore malformed records in the middle of a session.

Do not persist every streaming token as a separate event. Persist the assembled response and relevant completion or interruption metadata.

Never store API keys in session files or logs.

Session replay must reconstruct conversation state without triggering external actions.

## 7. Configuration Management

Implement centralized and validated configuration.

Support:

```bash
OPENAI_API_KEY=
OPENAI_MODEL=
ZENTRA_LOG_LEVEL=debug
```

Diagnostic logging is disabled by default for normal installed CLI usage (`logging.enabled = false`). The development script and `--debug` flag explicitly enable logging. `ZENTRA_LOG_LEVEL` controls verbosity only when logging is enabled; it must not enable file logging by itself.

Also support a global config file for non-sensitive settings.

Configuration precedence should be:

1. CLI arguments.

2. Environment variables.

3. Global configuration file.

4. Application defaults.

Validate configuration at startup using Zod or an equivalent typed validation mechanism.

Provide actionable error messages for missing or invalid configuration.

Use a configurable, explicitly documented model.

Never store the API key in the global configuration file.

Do not automatically load `.env` files from arbitrary projects in which the CLI is launched.

Avoid calling `process.env` directly from multiple modules. Resolve configuration centrally and inject the relevant configuration into dependent components.

## 8. Centralized Error Handling

Implement a consistent application error architecture using a custom AppError class.

The error should support:

- Error code.

- Human-readable message.

- Original cause.

- Retryability information where relevant.

Define meaningful application error codes, including:

```text
CONFIGURATION_ERROR
AUTHENTICATION_ERROR
RATE_LIMIT_ERROR
NETWORK_ERROR
PROVIDER_ERROR
SESSION_NOT_FOUND
SESSION_READ_ERROR
SESSION_WRITE_ERROR
INVALID_INPUT
REQUEST_CANCELLED
UNKNOWN_ERROR
```

Normalize external SDK and filesystem errors at the appropriate boundaries.

Implement a centralized CLI error handler responsible for rendering user-friendly error messages.

Requirements:

- Never expose unnecessary stack traces to normal users.

- Preserve detailed, sanitized diagnostic information when debug logging is enabled.

- Do not silently swallow errors.

- Handle recoverable errors without terminating the interactive CLI.

- Use appropriate process exit codes for fatal errors.

- Handle unhandled promise rejections and uncaught exceptions as a last-resort failure boundary.

- Do not call process.exit from business logic or provider modules.

- Do not duplicate error logging across multiple layers.

- Use `unknown` in catch blocks and narrow the error type safely.

Implement bounded retries only for appropriate transient failures. Do not automatically retry authentication errors or cancelled requests, or restart a stream after partial output has been received.

## 9. Logging

Implement a centralized logging module using Pino, kept behind the application logger boundary.

Logging behavior must depend on the execution mode:

- `npm run dev`: enable diagnostic logging by default and write logs to stderr. Configure the development script explicitly; do not rely on an unset `NODE_ENV` to detect development.

- `zentra`: disable diagnostic logging by default. Do not create a log directory or diagnostic files, and keep user-facing errors visible on stderr.

- `zentra --debug`: enable diagnostic logging and write structured JSON logs to `~/.zentra/logs/debug-<session-id>.log`. Create the directory and file lazily when needed. Use an execution ID if a session ID is not yet available.

Installing the npm package, displaying help, and displaying the version must not create diagnostic logs. Conversation JSONL persistence is independent of diagnostic logging and remains enabled in normal usage.

Support the following log levels:

- debug

- info

- warn

- error

Keep application logs separate from terminal conversation output.

Use structured logs with timestamps and relevant metadata.

Useful metadata may include:

- Session ID.

- Provider name.

- Model name.

- Request duration.

- Token usage.

- Error code.

Never log API keys, authentication headers, full API requests or responses, user prompts, sensitive environment variables, or source code. Redact sensitive fields from error diagnostics, including in debug mode.

Prevent log output from interfering with streamed terminal responses.

Document how to locate, review, and manually remove debug files. Flush enabled logging on graceful shutdown. Do not implement complex log rotation, external monitoring, or automatic log uploads or telemetry in Phase 1.

## 10. Coding Standards

Follow production-quality TypeScript and Node.js practices:

- Enable strict TypeScript compiler options.

- Avoid `any`.

- Prefer explicit types at module boundaries.

- Use async/await consistently.

- Keep functions focused on a single responsibility.

- Use descriptive variable and function names.

- Prefer immutable data where practical.

- Avoid hardcoded paths and unexplained magic values.

- Validate external and untrusted inputs at runtime.

- Use `node:` imports for Node.js built-in modules.

- Avoid blocking filesystem operations during interactive execution.

- Clean up resources during cancellation and shutdown.

- Ensure configuration and storage files have restrictive permissions where supported.

- Do not make unnecessary network calls.

Use interfaces for meaningful extensibility boundaries, but do not create an interface for every class or function.

Configure ESLint and Prettier.

Ensure compiled production code runs directly through Node.js without requiring ts-node or other development-only runtimes.

Configure appropriate npm scripts:

```json
{
  "dev": "...",
  "build": "...",
  "start": "...",
  "lint": "...",
  "lint:fix": "...",
  "format": "...",
  "format:check": "...",
  "typecheck": "...",
  "test": "...",
  "test:watch": "...",
  "test:coverage": "..."
}
```

## 11. Testing

Write meaningful unit and integration tests using Vitest.

Cover at least:

- Configuration validation and precedence.

- Application error normalization.

- Session creation.

- JSONL event serialization and parsing.

- Session persistence and recovery.

- Session listing and project filtering.

- Conversation history reconstruction.

- Context preparation.

- Provider streaming behavior.

- Request cancellation.

- Recoverable API errors.

- Logging mode behavior: development logs go to stderr, normal CLI execution creates no diagnostic files, and `--debug` creates a local log file. Verify redaction and that logging does not interfere with streamed output.

Mock the OpenAI provider or SDK when testing.

Use temporary directories for filesystem tests. Never modify the user's actual global application directory during tests.

Automated tests must not require an OpenAI API key or make paid API calls.

Avoid superficial tests that only test implementation details.

## 12. Documentation

Create a complete README containing:

- Project overview.

- Phase 1 features.

- Architecture overview.

- Folder structure and module responsibilities.

- Installation instructions.

- Configuration instructions.

- Development commands.

- Build and production usage.

- Global CLI installation using npm link.

- Available CLI commands.

- JSONL storage design.

- Error handling strategy.

- Development logging, the `--debug` flag, local diagnostic file location, and manual cleanup.

- Testing instructions.

- Known limitations.

- Future roadmap.

Include a simple architecture diagram explaining the interaction between the CLI, conversation service, provider, and session storage.

## 13. Out of Scope

Do not implement the following in Phase 1:

- Agent execution loop.

- Function calling.

- Filesystem tools for the AI.

- Shell command execution by the AI.

- Automatic code modification.

- Permission and sandbox systems.

- MCP integration.

- Subagents.

- Skills.

- RAG or vector databases.

- Context summarization.

- SQLite session indexing.

- Multiple LLM providers.

- Backend server.

- Web interface.

The architecture should accommodate these features later without implementing them prematurely.

## 14. Implementation Process

Before writing code:

1. Inspect the existing repository.

2. Identify existing configuration, conventions, and dependencies.

3. Present a concise implementation plan.

4. Explain important architectural decisions.

5. Preserve existing files and user changes unless modification is necessary.

Then implement the complete Phase 1.

After implementation:

1. Install the necessary dependencies.

2. Run TypeScript type checking.

3. Run ESLint.

4. Run formatting checks.

5. Run all automated tests.

6. Build the production application.

7. Verify the compiled CLI's help and version commands.

8. Test the interactive conversation flow using a mocked provider.

9. Verify session creation, persistence, and resumption.

Do not make live paid OpenAI API calls without explicit authorization.

Fix implementation errors discovered during validation.

Provide a final summary containing:

- What was implemented.

- Final folder structure.

- Important architectural decisions.

- Commands to run the project.

- Test and build results.

- Known limitations.

Prioritize maintainability, reliability, security, simplicity, and extensibility.

Do not overengineer the project simply to make it appear production-grade.
