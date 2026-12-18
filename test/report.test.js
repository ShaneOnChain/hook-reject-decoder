// Reading the metadata: which Hook rejected, in what order they ran, and what they said.

import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { buildReport } from '../src/report.js';
import { ACCOUNT, example, report } from './helpers.js';

const examples = readdirSync(new URL('../examples', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => file.replace('.json', ''));

for (const name of examples) {
  test(`${name}: the report matches the raw metadata`, async () => {
    const saved = example(name);
    const { executions } = await buildReport(saved);
    const onLedger = saved.tx.meta.HookExecutions.map(({ HookExecution }) => HookExecution);

    assert.equal(executions.length, onLedger.length);
    onLedger.forEach((raw, index) => {
      for (const [field, value] of Object.entries(raw)) assert.equal(executions[index][field], value);
      const byHand = Buffer.from(raw.HookReturnString, 'hex').toString('utf8').replace(/\0+$/, '');
      assert.equal(executions[index].message, byHand);
    });
  });
}

test('names the Hook that rejected, its slot and its message', async () => {
  const { verdict, headline, message, answer, executions } = await buildReport(example('wrong-size'));
  assert.equal(verdict, 'rejected');
  assert.equal(headline, 'dao_propose rejected this transaction');
  assert.equal(message, 'DUR param is missing or is not 8 bytes');
  assert.deepEqual(executions.map(({ slot, name, outcome }) => [slot, name, outcome]), [
    [0, 'dao_router', 'accepted'],
    [2, 'dao_propose', 'rejected'],
  ]);
  assert.equal(answer, 1);
});

test('shows accept messages in order and calls no Hook rejecting when the transaction succeeded', async () => {
  const { verdict, message, executions } = await buildReport(example('accepted'));
  assert.equal(verdict, 'accepted');
  assert.equal(message, 'Funding added to proposal');
  assert.deepEqual(executions.map((run) => [run.HookAccount.slice(0, 4), run.slot, run.message, run.outcome]), [
    ['rp3J', 0, 'NFT :: Outgoing or self Payment. Accepting.', 'accepted'],
    ['rUbL', 0, 'Routed to Propose', 'accepted'],
    ['rUbL', 2, 'Funding added to proposal', 'accepted'],
  ]);
});

test('skips the router and the refund Hook when picking the result', async () => {
  const { message, executions } = await buildReport(example('refund'));
  assert.deepEqual(executions.map((run) => run.message), ['Routed to Payout', 'Refund emitted', 'Refunds done']);
  assert.equal(message, 'Refund emitted');
  assert.equal(executions[1].emitted.length, 1);
  assert.equal(executions[2].emitted.length, 1);
});

test('REFALL is the one action where the refund Hook has the result', async () => {
  const { message } = await report({ result: 'tesSUCCESS', runs: [{ message: 'Routed to Refund' }, { message: 'Refunds done' }] });
  assert.equal(message, 'Refunds done');
});

test('reads Mainnet Hooks that answer with a source file and line', async () => {
  const { headline, message, why, executions } = await buildReport(example('mainnet-rejected'));
  assert.equal(headline, 'The Evernode reputation Hook rejected this transaction');
  assert.equal(message, './src/reputation.c');
  assert.equal(executions[0].code, 0x185);
  assert.match(why, /reputation\.c, line 389/);
});

test('blames the ledger, not a Hook, when every Hook accepted and the transaction still failed', async () => {
  const { verdict, headline, message, answer, executions } = await buildReport(example('refused-by-ledger'));
  assert.equal(verdict, 'failed');
  assert.equal(answer, null);
  assert.equal(headline, 'The ledger refused this transaction, not a Hook');
  assert.equal(message, 'Insufficient balance to send.');
  assert.equal(executions[0].outcome, 'accepted');
});

test('a weak run or a callback that rolls back did not reject the transaction', async () => {
  const { verdict, headline, executions } = await report({
    result: 'tesSUCCESS',
    runs: [{ message: 'ok' }, { Flags: 0, HookResult: 2, message: 'no' }, { Flags: 2, HookResult: 2, message: 'no' }],
  });
  assert.equal(verdict, 'accepted');
  assert.equal(headline, 'No Hook rejected this transaction');
  assert.deepEqual(executions.map(({ run, outcome }) => [run, outcome]), [
    ['strong', 'accepted'],
    ['weak', 'rolled back'],
    ['callback', 'rolled back'],
  ]);
});

test('finds the rejecting run even when a weak run follows it', async () => {
  const { answer, message } = await report({
    runs: [{ message: 'fine' }, { HookResult: 2, message: 'no' }, { Flags: 0, HookResult: 2, message: 'later' }],
  });
  assert.equal(answer, 1);
  assert.equal(message, 'no');
});

test('reads metadata from before runs had Flags', async () => {
  const { answer, executions } = await report({ runs: [{ Flags: undefined }, { Flags: undefined, HookResult: 2, message: 'no' }] });
  assert.equal(answer, 1);
  assert.equal(executions[1].run, null);
  assert.equal(executions[1].outcome, 'rejected');
});

test('says so when the ledger recorded a rejection that no Hook owns up to', async () => {
  const { verdict, headline, message, answer, why } = await report({ runs: [{ message: 'Thank you' }] });
  assert.deepEqual({ verdict, message, answer }, { verdict: 'rejected', message: null, answer: null });
  assert.equal(headline, 'Rejected, but no Hook says it was the one');
  assert.match(why, /can't save what the Hooks changed/);
});

test('leaves out transactions that a failed transaction never really sent', async () => {
  const emissions = ['A'.repeat(64), 'B'.repeat(64)];
  const runs = [{ HookEmitCount: 1 }, { HookEmitCount: 1, Flags: 2 }];
  const sent = async (result) => (await report({ result, runs, emissions })).executions.map(({ emitted }) => emitted);
  assert.deepEqual(await sent('tesSUCCESS'), [[emissions[0]], [emissions[1]]]);
  assert.deepEqual(await sent('tecUNFUNDED_PAYMENT'), [[], [emissions[1]]]);
});

test('shows a message that the ledger cut off inside its last character', async () => {
  const cut = Buffer.from('\u00e9'.repeat(128)).subarray(0, 255).toString('hex').toUpperCase();
  const { message } = await report({ runs: [{ HookResult: 2, HookReturnString: cut }] });
  assert.equal(message, `${'\u00e9'.repeat(127)}\ufffd`);
});

test('a transaction without Hooks is not an error', async () => {
  const { verdict, headline, message } = await report({ result: 'tesSUCCESS' });
  assert.equal(verdict, 'no hooks');
  assert.equal(headline, 'No Hooks ran in this transaction');
  assert.equal(message, null);
});

test('a transaction that is not final yet can lack a ledger and a date', async () => {
  const { final, ledger, date } = await report({ result: 'tesSUCCESS', ledger_index: undefined, date: undefined, validated: undefined });
  assert.deepEqual({ final, ledger, date }, { final: false, ledger: null, date: null });
});

test('decodes return codes: hex, with negatives as the top bit plus the size', async () => {
  const codes = ['0', '2f9', '8000000000000010', '7fffffffffffffff'];
  const { executions } = await report({ result: 'tesSUCCESS', runs: codes.map((HookReturnCode) => ({ HookReturnCode })) });
  assert.deepEqual(executions.map(({ code }) => code), [0, 761, -16, '9223372036854775807']);
  assert.deepEqual(executions.map(({ codeName }) => codeName), [null, null, 'GUARD_VIOLATION', null]);
});

test('tells two copies of the same Hook apart by the order they ran in, or admits it cannot', async () => {
  const [A, B] = ['A'.repeat(64), 'B'.repeat(64)];
  const slots = async (...runs) => {
    const { executions } = await report({ result: 'tesSUCCESS', runs }, { [ACCOUNT]: [A, null, B, A] });
    return executions.map(({ slot }) => slot);
  };
  assert.deepEqual(await slots({ HookHash: A }, { HookHash: B }, { HookHash: A }), [0, 2, 3]);
  assert.deepEqual(await slots({ HookHash: A }, { HookHash: B }), [0, 2]);
  assert.deepEqual(await slots({ HookHash: B }, { HookHash: A }), [2, 3]);
  assert.deepEqual(await slots({ HookHash: A }), [null]);
  assert.deepEqual(await slots({ HookHash: A, Flags: 2 }, { HookHash: A, Flags: 2 }), [0, 3]);
});

test('lists the slots that hold a Hook', async () => {
  const { installed } = await report({ result: 'tesSUCCESS' }, { [ACCOUNT]: ['A'.repeat(64), null, 'B'.repeat(64)] });
  assert.deepEqual(installed, { [ACCOUNT]: [0, 2] });
});

test('leaves the slot open when the ledger can no longer tell', async () => {
  const { headline, executions } = await report({ runs: [{ HookResult: 2, message: 'no' }] });
  assert.equal(executions[0].slot, null);
  assert.equal(headline, 'A Hook on rDL5cH…qXFK rejected this transaction');
});
