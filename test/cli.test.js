// The command line, run for real against a stand-in node that serves a saved transaction.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { example, hex } from './helpers.js';

const CLI = fileURLToPath(new URL('../cli.js', import.meta.url));
const { tx, chains } = example('wrong-size');
const NASTY = 'E'.repeat(64);
const nasty = structuredClone(tx);
nasty.hash = NASTY;
nasty.meta.HookExecutions[1].HookExecution.HookReturnString = hex('\u001b[2J\u009b31mgone');

const JUST_SENT = 'F'.repeat(64);
let asked = 0;
function justSent() {
  asked += 1;
  return asked === 1 ? { hash: JUST_SENT } : { ...tx, hash: JUST_SENT };
}

const answers = {
  tx: ({ transaction }) => {
    if (transaction === JUST_SENT) return justSent();
    return { [tx.hash]: tx, [NASTY]: nasty }[transaction] ?? { error: 'txnNotFound' };
  },
  ledger_entry: ({ hook }) => ({ node: { Hooks: chains[hook.account].map((HookHash) => ({ Hook: { HookHash } })) } }),
};

let server;
let node;
before(async () => {
  server = createServer(async (request, response) => {
    const { method, params } = JSON.parse(Buffer.concat(await request.toArray()));
    response.end(JSON.stringify({ result: answers[method](params[0]) }));
  });
  await new Promise((ready) => server.listen(0, ready));
  node = `http://localhost:${server.address().port}`;
});
after(() => server.close());

const run = (...args) => new Promise((done) => {
  execFile(process.execPath, [CLI, '--node', node, ...args], (error, stdout, stderr) => done({ exit: error?.code ?? 0, stdout, stderr }));
});

test('prints the answer, the slot and every ledger field', async () => {
  const { exit, stdout } = await run(tx.hash);
  assert.equal(exit, 0);
  assert.match(stdout, /^dao_propose rejected this transaction\n/);
  assert.match(stdout, /Fix {3}Send DUR as exactly 8 bytes/);
  assert.match(stdout, /\n {2}2 {2}dao_propose {2}rejected\n/);
  for (const { HookExecution } of tx.meta.HookExecutions) {
    for (const field of ['HookAccount', 'HookHash', 'HookReturnCode', 'HookReturnString']) {
      assert.ok(stdout.includes(HookExecution[field]), field);
    }
  }
});

test('--json prints the whole report', async () => {
  const { exit, stdout } = await run(tx.hash, '--json');
  assert.equal(exit, 0);
  const report = JSON.parse(stdout);
  assert.equal(report.verdict, 'rejected');
  assert.equal(report.executions[report.answer].name, 'dao_propose');
});

test('--exit-code exits with 1 for a rejection', async () => {
  assert.equal((await run(tx.hash, '--exit-code')).exit, 1);
});

test('exits with 2 and a reason when there is nothing to decode', async () => {
  const unknown = await run('0'.repeat(64));
  assert.equal(unknown.exit, 2);
  assert.match(unknown.stderr, /has no transaction with this hash/);

  const typo = await run('ABC', '--json');
  assert.equal(typo.exit, 2);
  assert.deepEqual(JSON.parse(typo.stdout), { error: 'bad-hash', message: 'A transaction hash has 64 characters. This one has 3.' });

  assert.match((await run(tx.hash, '--bogus')).stderr, /^Unknown option '--bogus'\. See --help\.\n$/);
});

test('waits for a transaction that is not in a ledger yet', async () => {
  const { exit, stdout } = await run(JUST_SENT);
  assert.equal(exit, 0);
  assert.equal(asked, 2);
  assert.match(stdout, /^dao_propose rejected this transaction\n/);
});

test('a Hook cannot send control codes to the terminal', async () => {
  for (const args of [[NASTY], [NASTY, '--json']]) {
    const { stdout } = await run(...args);
    assert.match(stdout, /gone/);
    assert.doesNotMatch(stdout, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
  }
});
