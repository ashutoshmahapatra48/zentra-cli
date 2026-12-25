import { command } from './commands.js';
import { welcome } from './renderer.js';
import type { SessionService } from '../core/session/session.service.js';
import type { Session } from '../core/session/session.types.js';
import { createInterface } from 'node:readline';
import chalk from 'chalk';
import ora from 'ora';
import { Conversation } from '../core/conversation/conversation.service.js';
import type { Store } from '../storage/session-store.interface.js';
import type { Provider } from '../providers/provider.interface.js';
import { report } from '../errors/error-handler.js';
import type { logger } from '../logger/logger.js';

/**
 * Run the prompt loop until EOF, /exit or an idle interrupt.
 * @param store Persists turns for the active conversation.
 * @param sessions Manages session selection for this working directory.
 * @param provider Streams model replies.
 * @param session Initial session, either new or resumed.
 * @param maxTurns Maximum completed turns sent as context.
 * @param log Optional diagnostics for timing, usage and failures.
 * @param key Credential to redact from prompts and persisted replies.
 */
export async function interactive(
  store: Store,
  sessions: SessionService,
  provider: Provider,
  session: Session,
  maxTurns: number,
  log: Awaited<ReturnType<typeof logger>>,
  key: string,
) {
  const chat = new Conversation(store, provider, session, maxTurns, key);
  welcome(session);
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> ',
  });
  let active: AbortController | undefined;
  /** Cancel the current response on Ctrl+C, or close readline when idle. */
  function interrupt() {
    if (active) active.abort();
    else rl.close();
  }
  rl.on('SIGINT', interrupt);
  process.on('SIGINT', interrupt);
  try {
    rl.prompt();
    for await (const line of rl) {
      const input = line.trim();
      try {
        if (input === '/exit') break;
        if (input.startsWith('/')) await command(input, chat, sessions);
        else if (input) {
          active = new AbortController();
          const start = Date.now();
          const spinner = ora({
            text: 'Thinking',
            isSilent:
              !process.stdin.isTTY ||
              !process.stderr.isTTY ||
              !process.stderr.columns,
            discardStdin: false,
            isEnabled: Boolean(
              process.stderr.columns &&
              process.stderr.isTTY &&
              process.stdin.isTTY,
            ),
          });
          console.log(chalk.green('Assistant'));
          spinner.start();
          try {
            const result = await chat.ask(
              input.replaceAll(key, '[redacted]'),
              active.signal,
              // Stopping Ora resets the cursor. Repeating it would overwrite earlier deltas.
              (text) => {
                if (spinner.isSpinning) spinner.stop();
                process.stdout.write(text);
              },
              () =>
                console.error('Context limited to latest', maxTurns, 'turns.'),
            );
            log?.completed(Date.now() - start, result?.usage);
          } finally {
            if (spinner.isSpinning) spinner.stop();
            active = undefined;
            console.log();
          }
        }
      } catch (error) {
        const code = report(error);
        log?.failure(code);
      }
      rl.prompt();
    }
  } finally {
    process.off('SIGINT', interrupt);
    rl.close();
  }
}
