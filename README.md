# Zentra

A Node.js 22+ terminal coding assistant. Phase 1 streams OpenAI Responses API answers and remembers conversations per working directory.

## Install and run

From the checkout run npx npm@11 ci (builds via prepare), then npm link for global use. With Node 22.9 or newer, npm run dev and npm start load the optional .env in this checkout. Copy .env.example to .env and set OPENAI_API_KEY there. Shell variables take precedence. For the linked zentra command, export OPENAI_API_KEY in your shell. The global command ignores project .env files.

```sh
npm run build
npm start
zentra --help
zentra --version
zentra --model gpt-4.1-mini
zentra history
zentra --continue
zentra --resume <session-id>
zentra --debug
```

Run zentra and type a question. Use /help, /history, /new, /clear (display only) or /exit. Ctrl+C cancels generation or exits at the prompt. EOF ends input.

## Settings

Optional ~/.zentra/config.json example

```json
{ "model": "gpt-4.1-mini", "maxTurns": 20, "logLevel": "debug" }
```

These are the defaults. CLI options override OPENAI_MODEL and ZENTRA_LOG_LEVEL, then file settings and defaults. Resuming uses the same configuration precedence as a new session. Choose a model available to your account. Log levels are debug, info, warn and error. Level alone leaves diagnostics disabled.

## Architecture

```text
src/index.ts → cli/ (commands and rendering) → core/conversation/ → core/session/ (session selection and history)
                                             ├→ providers/openai/ → OpenAI
                                             └→ storage/ → JSONL
config/ validates settings, errors/ handles failures, logger/ controls Pino
tests/unit/ and tests/integration/ covers services and compiled CLI
```

Each ~/.zentra/sessions/YYYY/MM/DD/session-<uuid>.jsonl contains a versioned creation event followed by message.user, message.assistant and response.completed or response.interrupted events per turn. Older combined turn records remain readable. History titles use the first prompt. Text is stored locally in plaintext. Only latest complete turns go to OpenAI. The limit counts turns, so long messages can exceed model limits. History scans files. Use one writer per session. Exclusive .lock files guard appends and stale writers must resume. After a crash verify the recorded PID has stopped before removing a stale lock. The next append trims an unterminated tail. Invalid complete records raise a read error.

The CLI reports application errors on stderr and accepts another prompt after recoverable failures. Transient failures get one retry before output begins. Development diagnostics use stderr. --debug writes structured timing, usage and error codes under ~/.zentra/logs/debug-<session-or-execution-id>.log. Review with a text editor and delete individual files manually after exiting.

## Development

Run npm run dev for TypeScript execution. Use npm run typecheck, npm run lint, npm run lint:fix, npm run format and npm run format:check. Build before npm test, npm run test:watch or npm run test:coverage. Vitest uses mocked responses and temporary directories.

Future phases may add repository tools, editing, context summarization and additional providers. Today supply relevant code directly in chat.
