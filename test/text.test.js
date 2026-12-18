import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashIn } from '../src/decode.js';
import { accountIdOf, addressOf, printable, printableJson, textOf } from '../src/text.js';

test('decodes hex to UTF-8 and drops the zero byte that ends a C string', () => {
  assert.equal(textOf('6E6F7420746865206F776E657200'), 'not the owner');
  assert.equal(textOf('E29C93'), '\u2713');
  assert.equal(textOf(''), '');
  assert.equal(textOf('FF00'), null);
});

test('a message cannot drive the terminal or reorder the page', () => {
  assert.equal(printable('ok\u001b[2J\u009b\u202e\n'), 'ok\\u001b[2J\\u009b\\u202e\\n');
  assert.equal(printable('caf\u00e9 \u2713'), 'caf\u00e9 \u2713');
  const value = { message: 'a\u009b\u202e\nb' };
  assert.doesNotMatch(printableJson(value), /[\u009b\u202e]/);
  assert.deepEqual(JSON.parse(printableJson(value)), value);
});

test('converts addresses both ways, and refuses ones with a typo', async () => {
  for (const address of ['rDL5cHB5Uo7o3VVfvAk5rJS3QucESwqXFK', 'rrrrrrrrrrrrrrrrrrrrrhoLvTp', 'rrrrrrrrrrrrrrrrrrrrBZbvji']) {
    assert.equal(await addressOf(await accountIdOf(address)), address);
  }
  assert.equal(await accountIdOf('rDL5cHB5Uo7o3VVfvAk5rJS3QucESwqXFL'), null);
  assert.equal(await accountIdOf('hello'), null);
});

test('finds the hash in a pasted link', () => {
  const hash = '7ADFEB26572C99C00E8DC067EFB5DCDB8D3E2C28A52F9FF0532F03BA25A54DAF';
  assert.equal(hashIn(` ${hash.toLowerCase()}\n`), hash);
  assert.equal(hashIn(`https://xahauexplorer.com/en/tx/${hash}?x=1`), hash);
  assert.throws(() => hashIn(`${hash}0`), /This one has 65/);
  assert.throws(() => hashIn('hello'), /not a transaction hash/);
});
