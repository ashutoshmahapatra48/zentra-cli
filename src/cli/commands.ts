import type { SessionService } from '../core/session/session.service.js';
import type { Conversation } from '../core/conversation/conversation.service.js';
import { history } from './renderer.js';
/** Handle a slash command locally. Only /new replaces the active conversation session. */
export async function command(
  input: string,
  chat: Conversation,
  sessions: SessionService,
) {
  if (input === '/help') console.log('/new  /clear  /history  /exit  /help');
  else if (input === '/clear') console.clear();
  else if (input === '/history') history(await sessions.list());
  else if (input === '/new') {
    chat.session = await sessions.create(chat.session.model);
    console.log('New session', chat.session.sessionId);
  } else if (input.startsWith('/'))
    console.error('Unknown command. Try /help.');
}
