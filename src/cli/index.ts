import { root, sessionsPath } from '../config/paths.js';
import { SessionService } from '../core/session/session.service.js';
import { config } from '../config/config.js';
import { JsonStore } from '../storage/jsonl-session.store.js';
import { openai } from '../providers/openai/openai.provider.js';
import { report } from '../errors/error-handler.js';
import { logger } from '../logger/logger.js';
import { history } from './renderer.js';
import { interactive } from './interactive.js';
import { Command, Option } from 'commander';
const store = new JsonStore(sessionsPath);
const sessions = new SessionService(store, process.cwd());
export const cli = new Command()
  .name('zentra')
  .version('0.1.0')
  .description('Interactive coding assistant')
  .option('--model <model>', 'Select OpenAI model')
  .option('--debug', 'Write diagnostics to ~/.zentra/logs')
  .addOption(new Option('--dev').hideHelp())
  .addOption(
    new Option('--continue', 'Continue latest session').conflicts('resume'),
  )
  .option('--resume <session-id>', 'Resume by ID');

cli
  // History is local and should work without OpenAI credentials.
  .command('history')
  .description('List project sessions')
  .action(async () => history(await sessions.list()));
/** Resolve configuration and session state for a chat, then flush diagnostics on exit. */
cli.action(async (options) => {
  let log: Awaited<ReturnType<typeof logger>>;
  try {
    const { key, model, maxTurns, logLevel } = await config(
      root,
      options.model,
    );
    const session =
      options.continue || options.resume
        ? await sessions.resume(options.resume)
        : await sessions.create(model);
    log = logger(root, session.sessionId, logLevel, options.debug, options.dev);
    await interactive(
      store,
      sessions,
      openai(key, model),
      { ...session, model },
      maxTurns,
      log,
      key,
    );
  } catch (error) {
    const code = report(error);
    log?.failure(code);
    process.exitCode = 1;
  } finally {
    await log?.close();
  }
});
