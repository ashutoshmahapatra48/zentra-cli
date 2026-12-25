import { randomUUID } from 'node:crypto';
import type { Session, Turn } from '../session/session.types.js';
import type { Store } from '../../storage/session-store.interface.js';
import type { Provider } from '../../providers/provider.interface.js';
import { AppError } from '../../errors/app-error.js';

export class Conversation {
  /** Bind a provider and store to a session with a bounded context and optional secret redaction. */
  constructor(
    private store: Store,
    private provider: Provider,
    public session: Session,
    private maxTurns: number,
    private secret?: string,
  ) {}
  /**
   * Stream a reply and save the turn, including partial output on interruption.
   * @param content User text with any credentials already redacted.
   * @param signal Cancels the active provider request.
   * @param emit Receives each text fragment in order.
   * @param notify Called when older completed turns are omitted from the request.
   * @returns Provider completion metadata after the turn is saved.
   * @throws AppError on cancellation or a provider or storage failure.
   */
  async ask(
    content: string,
    signal: AbortSignal,
    emit: (text: string) => void,
    notify: () => void,
  ) {
    const session = this.session;
    // Interrupted answers remain visible in history but cannot supply context for a later turn.
    const history = session.turns.filter(
      (turn) => turn.type === 'response.completed',
    );
    if (history.length > this.maxTurns) notify();
    const messages = history
      .slice(-this.maxTurns)
      .flatMap((turn) => [turn.user, turn.assistant]);
    const user = {
      role: 'user' as const,
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      content,
    };
    let answer = '';
    let completion: Turn['completion'];
    try {
      completion = await this.provider.stream(
        [...messages, user],
        signal,
        (text) => {
          answer += text;
          emit(text);
        },
      );
      if (signal.aborted) throw new AppError('REQUEST_CANCELLED', 'Cancelled.');
    } finally {
      // Persist once even if the stream fails before it emits any text.
      const timestamp = new Date().toISOString();
      await this.store.append(session, {
        version: 1,
        type:
          completion && !signal.aborted
            ? 'response.completed'
            : 'response.interrupted',
        timestamp,
        sessionId: session.sessionId,
        user,
        assistant: {
          role: 'assistant',
          id: randomUUID(),
          createdAt: timestamp,
          content: this.secret
            ? answer.replaceAll(this.secret, '[redacted]')
            : answer,
        },
        completion,
      });
    }
    return completion;
  }
}
