// The plain-English part: every rejection XahauDAO can give has a reason and a fix, and the
// explanations use what was really sent.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildReport } from '../src/report.js';
import { example, hex, report } from './helpers.js';

const OTHER = 'rp3J4hKXxzw8pYu8AiJmecJkPvzRkcyuiT';
const VOTE = '077976031C80A8C913D58CE1B0D620623CF5FA5C7E11E293EE06E93C1EC82E0D';
const SUBSCRIPTION = 'B226FA2F1F8DF6D9EAB0D6EED63537B1E10089402AC88D9D74B0C9EFD5CDD180';

const dao = (message, fields = {}) => report({ runs: [{ HookHash: VOTE, HookResult: 2, message }], ...fields });

// Every reject string in the v0.1 sources of github.com/XahauDAO/xahau-dao.
const messages = JSON.parse(readFileSync(new URL('./xahaudao-messages.json', import.meta.url), 'utf8'));

test(`explains all ${messages.length} rejections in XahauDAO's Hooks`, async () => {
  for (const message of messages) {
    const { why, fix } = await dao(message);
    assert.ok(why && fix, `no explanation for: ${message}`);
    assert.doesNotMatch(why + fix, /undefined|null|NaN|\[object/, message);
    assert.doesNotMatch(why + fix, /\u2014/, message);
  }
});

const sentWrong = [
  ['a value that is too short', 'ID param is missing or is not 8 bytes', { ID: '40' },
    'ID was sent as 1 byte. The Hook reads exactly 8.',
    'Send ID as exactly 8 bytes: the proposal ID. If you meant 64, send 0000000000000040. If you meant 40, send 0000000000000028.'],
  ['a number sent as text', 'ID param is missing or is not 8 bytes', { ID: hex('129') },
    'ID was sent as 3 bytes. The Hook reads exactly 8.',
    'Send ID as exactly 8 bytes: the proposal ID. If you meant 129, send 0000000000000081.'],
  ['decimal digits sent as hex', 'THRESH must be 1 byte from 10 to 100', { THRESH: '65' },
    'THRESH was sent as 65, which reads as 101 percent. The Hook does not allow that.',
    'Send THRESH as exactly 1 byte: a whole percentage, from 10 to 100. If you meant 65, send 41.'],
  ['the digit 1 sent as text', 'CHG param must be 1 byte equal to 1', { CHG: hex('1') },
    'CHG was sent as 31, which reads as 49. The Hook does not allow that.',
    'Send CHG as exactly 1 byte: 01, or leave it out. If you meant 1, send 01.'],
  ['a value that no reading brings into range', 'SLOT must be 1 byte from 0 to 63', { SLOT: '64' },
    'SLOT was sent as 64, which reads as 100. The Hook does not allow that.',
    'Send SLOT as exactly 1 byte: a whole number, from 0 to 63.'],
  ['an address sent as text', 'DEST param is missing or is not 20 bytes', { DEST: hex('rDL5cHB5Uo7o3VVfvAk5rJS3QucESwqXFK') },
    'DEST was sent as 34 bytes. The Hook reads exactly 20.',
    'Send DEST as exactly 20 bytes: an AccountID. You sent the r-address as text. Its AccountID is 875C253FD35CC31A7D52127A5BC6792C5449C4F9.'],
  ['an address with a length byte in front', 'DEST param is missing or is not 20 bytes', { DEST: '14875C253FD35CC31A7D52127A5BC6792C5449C4F9' },
    'DEST was sent as 21 bytes. The Hook reads exactly 20.',
    'Send DEST as exactly 20 bytes: an AccountID. Without the extra byte it is 875C253FD35CC31A7D52127A5BC6792C5449C4F9, which is rDL5cHB5Uo7o3VVfvAk5rJS3QucESwqXFK.'],
  ['nothing at all', 'DEST param is missing or is not 20 bytes', {},
    'This transaction has no DEST parameter.',
    'Send DEST as exactly 20 bytes: an AccountID.'],
  ['a zero byte after the action', 'Unknown DAO action', { ACT: '564F544500' },
    'ACT was sent as 564F544500. The name has to match exactly, in capitals and with no zero byte after it.',
    'Send ACT as 564F5445, which is VOTE.'],
];

for (const [what, message, parameters, why, fix] of sentWrong) {
  test(`spots ${what}`, async () => {
    const result = await dao(message, { parameters });
    assert.equal(result.why, why);
    assert.equal(result.fix, fix);
  });
}

test('never rounds a time up to the limit it just missed', async () => {
  const { why } = await dao('DUR is below the DAO minimum duration (DAO_MIN_DUR)', { parameters: { DUR: '0000000000000E0F' } });
  assert.match(why, /3599 seconds \(over 59\.9 minutes\)/);
});

test('points a funder to OWED when a refund finds no proposal', async () => {
  const { fix } = await dao('Proposal not found', { parameters: { ACT: hex('REFUND'), ID: '0000000000000040' } });
  assert.match(fix, /ACT set to OWED/);
});

test('names the empty parameter that turned a Payment into a subscription', async () => {
  const { why } = await dao('Payment must match subscription price', { TransactionType: 'Payment', Amount: '1000000', parameters: { TASK: '' } });
  assert.match(why, /TASK was sent empty, which counts as not sending it\. This one sent 1 XAH/);
});

test('links a DAO rejection to the line it came from', async () => {
  const { source } = await buildReport(example('wrong-size'));
  assert.match(source, /xahau-dao\/blob\/[0-9a-f]{40}\/hooks\/src\/dao_propose\.c#L163$/);
});

test('allows for the #line directive in dao_subscription.c, which puts its numbers 5 behind', async () => {
  const { source } = await report({ runs: [{ HookHash: SUBSCRIPTION, HookResult: 2, HookReturnCode: '22f', message: 'x' }] });
  assert.match(source, /dao_subscription\.c#L564$/);
});

test('explains endings that carry no message', async () => {
  const ending = (run) => report({ runs: [{ HookResult: 2, ...run }] }).then(({ why }) => why);
  assert.match(await ending({ HookResult: 1 }), /crashed/);
  assert.match(await ending({ HookResult: 0 }), /ended without accepting or rejecting/);
  assert.match(await ending({ HookReturnCode: '8000000000000010' }), /guard violation/);
  assert.match(await ending({ HookReturnCode: '8000000000000026' }), /does not have the reserve/);
  assert.match(await ending({ HookReturnCode: '8000000000000001' }), /ends without an answer/);
  assert.match(await ending({ HookReturnCode: '8000000000000005' }), /DOESNT_EXIST/);
  assert.match(await ending({ HookReturnString: 'FF00FE' }), /not text/);
  assert.match(await ending({ HookReturnCode: '2a' }), /return code 42/);
});

test('tells a ClaimReward sender how long to wait', async () => {
  const { why } = await report({ TransactionType: 'ClaimReward', runs: [{ HookResult: 2, message: 'You must wait 0172800 seconds' }] });
  assert.equal(why, 'The reward can be claimed once per period, and this claim came 172800 seconds (2 days) too early.');
});

test('says nothing rather than guess at a message it does not know', async () => {
  for (const message of [
    'not the owner',
    'KYC is missing for this account',
    'XAH must be sent to this account',
    'You must wait 60 seconds',
    'Partial payment refused. Send the full 10 XAH',
  ]) {
    const { why, fix } = await report({ runs: [{ HookResult: 2, message }] });
    assert.deepEqual({ message, why, fix }, { message, why: null, fix: null });
  }
});

test('treats an empty parameter as not sent, like the ledger does', async () => {
  const { why } = await dao('TASK must be 1 to 256 bytes', { parameters: { TASK: '' } });
  assert.equal(why, 'TASK was sent empty. To the ledger that is the same as not sending it.');
});

test('says what happens next when a payment the DAO sent fails', async () => {
  const { verdict, message, why } = await report({
    result: 'tecNO_PERMISSION',
    runs: [{ HookHash: VOTE, Flags: 2, message: 'Payout failed. Proposal restored' }],
  });
  assert.equal(verdict, 'failed');
  assert.equal(message, 'No permission to perform requested operation.');
  assert.match(why, /^A Hook sent this transaction\. It failed.*The claim is open again/);
});

test('uses the notes of the Hook that answered, not of another one in the same transaction', async () => {
  const { message, why } = await report({
    runs: [{ HookAccount: OTHER, HookResult: 2, message: 'Native XAH only' }, { HookHash: VOTE, Flags: 2, message: 'Payout failed. Proposal restored' }],
  });
  assert.deepEqual({ message, why }, { message: 'Native XAH only', why: null });
});

test('does not use the DAO\'s notes for someone else\'s Hook', async () => {
  const { why } = await report({ runs: [{ HookResult: 2, message: 'Proposal not found' }] });
  assert.equal(why, null);
});

test('still knows the DAO after its Hooks are replaced by a newer build', async () => {
  const HookAccount = 'rUbLUsCWkqXQ2RzthuFMCYJtGAwwEE9aDU';
  const [router, vote] = ['C'.repeat(64), 'D'.repeat(64)];
  const { headline, why, source } = await report(
    { runs: [{ HookAccount, HookHash: router, message: 'Routed to Vote' }, { HookAccount, HookHash: vote, HookResult: 2, message: 'Already voted with full stake' }] },
    { [HookAccount]: [router, null, null, vote] },
  );
  assert.equal(headline, 'dao_vote rejected this transaction');
  assert.match(why, /already voted/);
  assert.equal(source, 'https://github.com/XahauDAO/xahau-dao');
});
