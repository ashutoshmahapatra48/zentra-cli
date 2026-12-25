import type { Session, Turn } from '../core/session/session.types.js';
export interface Store {
  /** Persist a session header and return an empty session ready for appends. */
  create(cwd: string, model: string): Promise<Session>;
  /** Reconstruct sessions for the exact working directory, most recently active first. */
  list(cwd: string): Promise<Session[]>;
  /** Save one completed or interrupted turn and update the supplied session after the write succeeds. */
  append(session: Session, event: Turn): Promise<void>;
}
