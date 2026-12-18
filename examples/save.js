// Saves a transaction, with the Hook chain around it, as a file the tests and the page can use.
// Usage: node examples/save.js <hash> <name>

import { writeFileSync } from 'node:fs';
import { findChains, hashIn, NETWORKS } from '../src/decode.js';
import { findTransaction } from '../src/ledger.js';

const [, , hash, name] = process.argv;
const { network, tx } = await findTransaction(hashIn(hash), NETWORKS);
const chains = await findChains(NETWORKS[network], tx);
writeFileSync(new URL(`./${name}.json`, import.meta.url), `${JSON.stringify({ network, tx, chains }, null, 2)}\n`);
console.log(`${name}.json: ${tx.meta.TransactionResult} on ${network}`);
