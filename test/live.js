// Asks the public nodes for every example again and checks that the answer is still the same.
// Run with: npm run test:live. The Testnet node forgets transactions after about two months.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decode } from '../src/decode.js';
import { buildReport } from '../src/report.js';
import { EXAMPLES } from '../web/examples.js';
import { example } from './helpers.js';

for (const { hash, file } of EXAMPLES) {
  test(`${file} decodes the same from the network`, async () => {
    assert.deepEqual(await decode(hash), await buildReport(example(file)));
  });
}
