import { test, expect, afterEach, vi } from 'vitest';
import { mkdtemp, rm, writeFile, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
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
test('interactive CLI streams, resumes and isolates diagnostics', async () => {
  const home = await temp();
  const mock = join(home, 'mock.mjs');
  await writeFile(
    mock,
    `let attempt=0;globalThis.fetch=async (url,options)=>{
 const request=JSON.parse(options.body)
 if(attempt++===0)return new Response('{}',{status:401})
 const delta=request.input.length===3?'resumed':'first'
 return new Response('data: '+JSON.stringify({type:'response.output_text.delta',delta})+'\\n\\ndata: {"type":"response.completed","response":{"id":"r"}}\\n\\n',{headers:{'Content-Type':'text/event-stream'}})
 }`,
  );
  /** Run the compiled CLI with scripted input, a temporary home and a mocked OpenAI transport. */
  function run(...args: string[]) {
    const result = spawnSync(
      process.execPath,
      ['--import', mock, 'dist/index.js', ...args],
      {
        env: { HOME: home, USERPROFILE: home, OPENAI_API_KEY: 'fake-secret' },
        input: 'fail\nprivate prompt\n/exit\n',
        encoding: 'utf8',
        timeout: 10000,
      },
    );
    expect(result.status, result.stderr).toBe(0);
    return result;
  }
  run('--debug', '--help');
  run('--debug', '--version');
  expect(await readdir(home)).toEqual(['mock.mjs']);
  const first = run();
  expect(first.stderr).toContain('Check your OpenAI key');
  expect(first.stdout).toContain('first');
  const root = join(home, '.zentra');
  expect(await readdir(root)).toEqual(['sessions']);
  await writeFile(
    join(root, 'config.json'),
    JSON.stringify({ model: 'project-model' }),
  );
  const resumed = run('--continue', '--debug');
  expect(resumed.stdout).toContain('resumed');
  expect(resumed.stdout).toContain('project-model');
  const logs = join(root, 'logs');
  const data = await readFile(join(logs, (await readdir(logs))[0]), 'utf8');
  expect(data).toContain('durationMs');
  expect(data).not.toMatch(/private prompt|fake-secret|resumed/);
  expect(run('--dev').stderr).toContain('durationMs');
});

test('terminal streaming keeps the cursor after each delta', async () => {
  const home = await temp();
  const mock = join(home, 'terminal.mjs');
  await writeFile(
    mock,
    `
 Object.defineProperty(process.stdin,'isTTY',{value:true})
 Object.defineProperty(process.stderr,'isTTY',{value:true})
 process.stderr.columns=80
 // Capture cursor controls and text in one stream to check their relative order.
 process.stdout.write=process.stderr.write.bind(process.stderr)
 import {cursorTo,clearLine,moveCursor} from 'node:readline'
 for(const method of [cursorTo,clearLine,moveCursor])process.stderr[method.name]=method.bind(null,process.stderr)
 globalThis.fetch=async ()=>{
 const events=['Hello',', ','world!'].map(delta=>({type:'response.output_text.delta',delta}))
 events.push({type:'response.completed',response:{id:'done'}})
 return new Response(events.map(event=>'data: '+JSON.stringify(event)+'\\n\\n').join(''),{headers:{'Content-Type':'text/event-stream'}})
 }`,
  );
  const result = spawnSync(
    process.execPath,
    ['--import', mock, 'dist/index.js'],
    {
      env: {
        HOME: home,
        USERPROFILE: home,
        OPENAI_API_KEY: 'fake-secret',
        TERM: 'xterm',
      },
      input: 'hi\n/exit\n',
      encoding: 'utf8',
      timeout: 10000,
    },
  );
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toContain('Hello, world!');
  expect(result.stderr.split('world!')[1]).not.toContain('\x1b[1G');
});
