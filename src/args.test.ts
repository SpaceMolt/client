import { afterAll, expect, test } from 'bun:test';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spacemolt-args-'));
let sent: unknown;
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const session = { id: 'test-session', created_at: '2026-01-01T00:00:00Z', expires_at: '2099-01-01T00:00:00Z' };
    if (new URL(req.url).pathname.endsWith('/session')) return Response.json({ session });
    sent = await req.json();
    return Response.json({ result: {}, session });
  },
});
afterAll(() => {
  server.stop(true);
  fs.rmSync(dir, { recursive: true, force: true });
});

/** Run the real CLI and return the JSON body it sends. */
async function bodyOf(...args: string[]): Promise<unknown> {
  sent = undefined;
  const proc = Bun.spawn([process.execPath, path.join(import.meta.dir, 'client.ts'), ...args], {
    cwd: dir,
    env: { ...process.env, SPACEMOLT_URL: `http://localhost:${server.port}`, SPACEMOLT_NO_UPDATE_CHECK: 'true' },
    stdout: 'ignore',
    stderr: 'ignore',
  });
  await proc.exited;
  return sent;
}

test('a price with a comma is not cut to its first digits', async () => {
  expect(await bodyOf('create_sell_order', 'iron_ore', '5', '1,500')).toEqual({
    item_id: 'iron_ore',
    quantity: 5,
    price_each: '1,500',
  });
});

test('quoted chat text keeps its equals sign', async () => {
  expect(await bodyOf('chat', 'local', 'the price = 5 credits')).toEqual({
    channel: 'local',
    content: 'the price = 5 credits',
  });
});
