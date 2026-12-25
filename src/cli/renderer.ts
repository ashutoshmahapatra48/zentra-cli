import type { Session } from '../core/session/session.types.js';
import chalk from 'chalk';
/** Show the effective model and working directory at the start of an interactive session. */
export function welcome({ cwd, model }: Session) {
  console.log(
    chalk.cyan.bold('Zentra Coding Assistant'),
    '\nModel:',
    model,
    '\nProject:',
    cwd,
  );
}
/** Print session IDs, creation times and first-prompt previews in the supplied order. */
export function history(sessions: Session[]) {
  if (!sessions.length) console.log('No sessions for this directory.');
  for (const session of sessions)
    console.log(
      session.sessionId,
      session.timestamp,
      session.turns[0]?.user.content.replace(/\s+/g, ' ').slice(0, 64) ??
        '(empty)',
    );
}
