import type { Store } from '../../storage/session-store.interface.js';
import { AppError } from '../../errors/app-error.js';
export class SessionService {
  /** Scope all session operations to one working directory. */
  constructor(
    private store: Store,
    readonly cwd: string,
  ) {}
  /** Return this directory’s sessions in descending order of activity. */
  list() {
    return this.store.list(this.cwd);
  }
  /** Start an empty session with the selected model in this directory. */
  create(model: string) {
    return this.store.create(this.cwd, model);
  }
  /**
   * Find a session in this directory by ID, or select the most recent one when the ID is omitted.
   * @throws AppError if the directory has no matching session.
   */
  async resume(id?: string) {
    const session = (await this.list()).find(
      (item) => id === undefined || item.sessionId === id,
    );
    if (!session)
      throw new AppError(
        'SESSION_NOT_FOUND',
        'No matching session. Run zentra history.',
      );
    return session;
  }
}
