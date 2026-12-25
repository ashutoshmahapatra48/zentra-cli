import {
  glob,
  mkdir,
  readFile,
  writeFile,
  unlink,
  truncate,
  appendFile,
} from 'node:fs/promises';
import { join, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { jsonl } from '../utils/jsonl.js';
import {
  sessionEvent,
  created,
  turn,
  type Session,
  type Turn,
} from '../core/session/session.types.js';
import type { Store } from './session-store.interface.js';
import { AppError } from '../errors/app-error.js';

/** Validate a turn and encode its two messages followed by the response event that commits them. */
function serialize(event: Turn) {
  const { version, sessionId, timestamp, user, assistant, completion, type } =
    turn.parse(event);
  const common = { version, sessionId, timestamp };
  return jsonl(
    [
      {
        ...common,
        type: 'message.user',
        timestamp: user.createdAt,
        payload: user,
      },
      { ...common, type: 'message.assistant', payload: assistant },
      { ...common, type, payload: completion ?? {} },
    ].map((record) => sessionEvent.parse(record)),
  );
}

/**
 * Reconstruct turns from newline-terminated records after the session header.
 * @param lines JSONL records in append order, including legacy single-record turns.
 * @param id Expected session ID for every record.
 * @throws Error if a record is malformed, out of order or belongs to a different session.
 */
function replay(lines: string[], id: string) {
  const turns: Turn[] = [];
  let user: Turn['user'] | undefined;
  let assistant: Turn['assistant'] | undefined;
  for (const line of lines) {
    const raw = JSON.parse(line);
    if (raw?.sessionId !== id) throw Error('Session mismatch');
    // Older Phase 1 files stored an entire turn on one line.
    if (raw.user && raw.assistant) {
      if (user) throw Error('Incomplete turn');
      turns.push(turn.parse(raw));
      continue;
    }
    const event = sessionEvent.parse(raw);
    switch (event.type) {
      case 'message.user':
        if (user) throw Error('Duplicate user');
        user = { ...event.payload, role: 'user' };
        break;
      case 'message.assistant':
        if (!user || assistant) throw Error('Unexpected assistant');
        assistant = { ...event.payload, role: 'assistant' };
        break;
      case 'response.completed':
      case 'response.interrupted':
        if (!user || !assistant) throw Error('Missing messages');
        turns.push(
          turn.parse({
            ...event,
            user,
            assistant,
            completion:
              event.type === 'response.completed' ? event.payload : undefined,
          }),
        );
        user = undefined;
        assistant = undefined;
        break;
      default:
        throw Error('Unexpected header');
    }
  }
  // Only a terminal response event commits a group of messages.
  return turns;
}
/**
 * Return the byte offset immediately after the last committed JSONL record.
 * A crash may leave a partial line or complete messages without a terminal response.
 */
function committedBytes(data: Buffer) {
  let end = data.lastIndexOf(10) + 1;
  while (end > 0) {
    const start = data.lastIndexOf(10, end - 2) + 1;
    const record = JSON.parse(data.subarray(start, end - 1).toString());
    if (record.type !== 'message.user' && record.type !== 'message.assistant')
      break;
    sessionEvent.parse(record);
    end = start;
  }
  return end;
}
export class JsonStore implements Store {
  /** Use the supplied sessions directory as the root of the dated JSONL tree. */
  constructor(private root: string) {}
  /** Create a private session file under its UTC creation date and record the header size in bytes. */
  async create(cwd: string, model: string): Promise<Session> {
    const timestamp = new Date().toISOString();
    const event = created.parse({
      version: 1,
      type: 'session.created',
      timestamp,
      sessionId: randomUUID(),
      cwd,
      model,
    });
    const dir = join(this.root, ...timestamp.slice(0, 10).split('-'));
    const path = join(dir, 'session-' + event.sessionId + '.jsonl');
    const line = jsonl([
      { ...event, cwd: undefined, model: undefined, payload: { cwd, model } },
    ]);
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(path, line, { flag: 'wx', mode: 0o600 });
      return { ...event, path, turns: [], bytes: Buffer.byteLength(line) };
    } catch (error) {
      throw new AppError(
        'SESSION_WRITE_ERROR',
        'Cannot create session.',
        error,
      );
    }
  }
  /**
   * Replay sessions for the requested directory and sort them by latest activity.
   * @throws AppError if a file cannot be read or a complete record fails validation.
   */
  async list(cwd: string) {
    const sessions: Session[] = [];
    try {
      await mkdir(this.root, { recursive: true, mode: 0o700 });
      for await (const file of glob('*/*/*/session-*.jsonl', {
        cwd: this.root,
      })) {
        const path = join(this.root, file);
        const data = await readFile(path);
        const completeBytes = data.lastIndexOf(10) + 1;
        const lines = data
          .subarray(0, completeBytes - 1)
          .toString()
          .split('\n');
        const raw = JSON.parse(lines[0]);
        const header = created.parse({ ...raw, ...raw.payload });
        if (header.cwd !== cwd) continue;
        if (basename(file) !== 'session-' + header.sessionId + '.jsonl')
          throw Error('Session mismatch');
        const turns = replay(lines.slice(1), header.sessionId);
        const bytes = committedBytes(data);
        sessions.push({ ...header, path, bytes, turns });
      }
    } catch (error) {
      throw new AppError(
        'SESSION_READ_ERROR',
        'Check session permissions and JSONL records.',
        error,
      );
    }
    /** Use the creation time until the session has recorded its first turn. */
    function latest(session: Session) {
      return session.turns.at(-1)?.timestamp ?? session.timestamp;
    }
    return sessions.sort((a, b) => latest(b).localeCompare(latest(a)));
  }
  /**
   * Append one turn under an exclusive lock and advance the in-memory session.
   * @throws AppError if another writer holds the lock, the snapshot is stale or persistence fails.
   */
  async append(session: Session, event: Turn) {
    const lock = session.path + '.lock';
    try {
      await writeFile(lock, String(process.pid), { flag: 'wx', mode: 0o600 });
      try {
        // Recheck the committed offset under the lock before trimming any incomplete tail.
        const data = await readFile(session.path);
        if (
          committedBytes(data) !== session.bytes ||
          event.sessionId !== session.sessionId
        )
          throw Error('Stale session');
        const line = serialize(event);
        if (data.length > session.bytes)
          await truncate(session.path, session.bytes);
        await appendFile(session.path, line);
        // File offsets count UTF-8 bytes, which can differ from JavaScript string lengths.
        session.bytes += Buffer.byteLength(line);
        session.turns.push(event);
      } finally {
        await unlink(lock);
      }
    } catch (error) {
      throw new AppError(
        'SESSION_WRITE_ERROR',
        'Cannot save turn. Check write access and resume the latest session.',
        error,
      );
    }
  }
}
