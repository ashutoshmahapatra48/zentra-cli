import { test, expect, afterEach, vi } from 'vitest';
import { mkdtemp, rm, appendFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { config } from '../../src/config/config.js';
import { JsonStore } from '../../src/storage/jsonl-session.store.js';
import { Conversation } from '../../src/core/conversation/conversation.service.js';
import {
  openai,
  normalize,
} from '../../src/providers/openai/openai.provider.js';
import OpenAI from 'openai';

const dirs: string[] = [];
/** Create an isolated test directory and register it for cleanup after the test. */
async function temp() {
  const path = await mkdtemp(join(tmpdir(), 'zentra-'));
  dirs.push(path);
  return path;
}
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const path of dirs.splice(0))
    await rm(path, { recursive: true, force: true });
});
test('configuration precedence and validation', async () => {
  const root = await temp();
  await writeFile(join(root, 'config.json'), '{"model":"file","maxTurns":3}');
  const env = { OPENAI_API_KEY: 'fake', OPENAI_MODEL: 'env' };
  expect(await config(root, 'cli', env)).toMatchObject({
    model: 'cli',
    maxTurns: 3,
  });
  expect((await config(root, undefined, env)).model).toBe('env');
  await expect(config(root, undefined, {})).rejects.toMatchObject({
    code: 'CONFIGURATION_ERROR',
  });
});
test('replay, interruptions, context pruning, torn tail and concurrent edits', async () => {
  const store = new JsonStore(await temp());
  const session = await store.create('here', 'model');
  const signal = new AbortController();
  const provider = {
    stream: vi.fn(
      /** Simulate a successful response until the test injects a one-shot failure. */
      async () => ({ responseId: 'r' }),
    ),
  };
  const chat = new Conversation(store, provider, session, 1);
  const notify = vi.fn();
  /** Send a test prompt through the same conversation so successive calls share history. */
  const ask = (input: string) =>
    chat.ask(input, signal.signal, vi.fn(), notify);
  await ask('one');
  const [stale] = await store.list('here');
  await appendFile(session.path, '{"broken"');
  provider.stream.mockRejectedValueOnce(Error('offline'));
  await expect(ask('two')).rejects.toThrow('offline');
  await ask('three');
  const [saved] = await store.list('here');
  expect(saved.turns).toHaveLength(3);
  expect(await store.list('elsewhere')).toHaveLength(0);
  await expect(store.append(stale, saved.turns[0])).rejects.toMatchObject({
    code: 'SESSION_WRITE_ERROR',
  });
  chat.session = saved;
  await ask('four');
  expect(notify).toHaveBeenCalledOnce();
  expect(provider.stream).toHaveBeenLastCalledWith(
    [
      saved.turns[2].user,
      saved.turns[2].assistant,
      expect.objectContaining({ content: 'four' }),
    ],
    signal.signal,
    expect.any(Function),
  );
  await appendFile(session.path, 'bad\n{}\n');
  await expect(store.list('here')).rejects.toMatchObject({
    code: 'SESSION_READ_ERROR',
  });
});
test('stream deltas, retry transient failures and cancel', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response('{}', { status: 503 }))
    .mockResolvedValueOnce(
      new Response(
        'data: {"type":"response.output_text.delta","delta":"hello"}\n\ndata: {"type":"response.completed","response":{"id":"r"}}\n\n',
        { headers: { 'Content-Type': 'text/event-stream' } },
      ),
    );
  vi.stubGlobal('fetch', fetch);
  const provider = openai('fake', 'test');
  const controller = new AbortController();
  const emit = vi.fn();
  expect(await provider.stream([], controller.signal, emit)).toMatchObject({
    responseId: 'r',
  });
  expect(emit).toHaveBeenCalledWith('hello');
  expect(fetch).toHaveBeenCalledTimes(2);
  controller.abort();
  await expect(
    provider.stream([], controller.signal, emit),
  ).rejects.toMatchObject({ code: 'REQUEST_CANCELLED' });
  expect(
    normalize(new OpenAI.APIError(401, {}, 'bad', new Headers())).retryable,
  ).toBe(false);
});

import { readFile } from 'node:fs/promises';
import { logger } from '../../src/logger/logger.js';
test('debug output is lazy and respects severity', async () => {
  const root = await temp();
  const log = logger(root, 'test', 'error', true, false);
  log?.completed(1);
  await log?.close();
  await expect(
    readFile(join(root, 'logs', 'debug-test.log')),
  ).rejects.toMatchObject({ code: 'ENOENT' });
});
test('replay ignores an unfinished message group and reads legacy turns', async () => {
  const store = new JsonStore(await temp());
  const session = await store.create('project', 'model');
  const chat = new Conversation(
    store,
    { stream: async () => ({ responseId: 'done' }) },
    session,
    3,
  );
  await chat.ask('hello', new AbortController().signal, vi.fn(), vi.fn());
  const lines = (await readFile(session.path, 'utf8')).trimEnd().split('\n');
  expect(lines.map((line) => JSON.parse(line).type)).toEqual([
    'session.created',
    'message.user',
    'message.assistant',
    'response.completed',
  ]);
  await appendFile(
    session.path,
    JSON.stringify(session.turns[0]) +
      '\n' +
      lines[1] +
      '\n' +
      lines[2] +
      '\n{"bad"',
  );
  const [saved] = await store.list('project');
  expect(saved.turns).toHaveLength(2);
  await store.append(saved, saved.turns[0]);
  expect((await store.list('project'))[0].turns).toHaveLength(3);
});
