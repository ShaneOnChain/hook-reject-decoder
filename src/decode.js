// The whole job in one call: find the transaction, look up the Hook slots, write the report.

import { DecodeError, findChain, findTransaction, NETWORKS } from './ledger.js';
import { buildReport } from './report.js';

export { DecodeError, NETWORKS };

/**
 * @typedef {object} Parameter
 * @property {string} name         as text, or as hex when it is not text
 * @property {number} bytes
 * @property {string} value        hex, as on the ledger
 * @property {string|null} kind    text, account, number, seconds, drops, percent, hash or list
 * @property {string|null} reads   the value in plain terms
 *
 * @typedef {object} Execution     one Hook run. Keys in capitals are copied from the ledger unchanged.
 * @property {number|null} slot    null when the ledger can't tell
 * @property {string|null} name
 * @property {'strong'|'weak'|'callback'|null} run   only a strong run can reject
 * @property {string} outcome      accepted, rejected, rolled back, crashed or ended without an answer
 * @property {string|null} message HookReturnString as text, or null when it is not text
 * @property {number|string} code  HookReturnCode as a signed number, a string when too large for one
 * @property {string|null} codeName  what the Hook API calls a negative code
 * @property {string[]} emitted    hashes of the transactions this run sent, unless they were undone
 *
 * @typedef {object} Report
 * @property {string} hash
 * @property {string} network
 * @property {number|null} ledger
 * @property {string|null} date
 * @property {boolean} final       false while the ledger is not validated yet, when ledger and date can be missing
 * @property {string} type
 * @property {string} account
 * @property {string|null} destination
 * @property {string|null} amount
 * @property {number} flags
 * @property {string|null} emittedBy  the transaction whose Hook sent this one
 * @property {string} result       the ledger's result code
 * @property {'rejected'|'accepted'|'failed'|'no hooks'} verdict
 * @property {string} headline
 * @property {string|null} message
 * @property {string|null} why
 * @property {string|null} fix
 * @property {string|null} source  link to the code that rejected
 * @property {number|null} answer  index in `executions` of the run to read first
 * @property {Parameter[]} parameters
 * @property {Execution[]} executions
 * @property {Record<string, number[]>} installed  slots that hold a Hook, per account
 */

/** Finds a transaction hash in whatever was pasted: the hash itself, or a link to an explorer. */
export function hashIn(text) {
  const hash = text.match(/\b[0-9A-F]{64}\b/i)?.[0];
  if (hash) return hash.toUpperCase();
  const word = text.trim();
  throw new DecodeError(
    'bad-hash',
    /^[0-9A-F]+$/i.test(word)
      ? `A transaction hash has 64 characters. This one has ${word.length}.`
      : 'That is not a transaction hash. A hash has 64 characters, 0 to 9 and A to F.',
  );
}

/**
 * Decodes one transaction.
 * @param {string} input  a transaction hash, or text that contains one
 * @param {Record<string, { label: string, node: string }>} [networks]  where to look, both networks by default
 * @returns {Promise<Report>}
 */
export async function decode(input, networks = NETWORKS) {
  const { network, tx } = await findInLedger(hashIn(input), networks);
  return buildReport({ network, tx, chains: await findChains(networks[network], tx) });
}

/** A transaction that was only just sent has no result yet. Ledgers close every few seconds, so wait for one. */
async function findInLedger(hash, networks) {
  let found = await findTransaction(hash, networks);
  for (let tries = 0; !found.tx.meta && tries < 8; tries += 1) {
    await new Promise((resume) => { setTimeout(resume, 1500); });
    found = await findTransaction(hash, { [found.network]: networks[found.network] });
  }
  if (found.tx.meta) return found;
  throw new DecodeError('pending', `${networks[found.network].label} has this transaction, but it is not in a ledger yet. Try again in a moment.`);
}

/**
 * The Hooks on each account as they were just before the transaction. A Hook installed earlier in
 * the same ledger is only visible one ledger later, so that is the second place to look.
 */
export async function findChains(network, { meta, ledger_index: ledger }) {
  const runs = (meta.HookExecutions ?? []).map(({ HookExecution }) => HookExecution);
  const accounts = [...new Set(runs.map(({ HookAccount }) => HookAccount))];
  const chains = await Promise.all(accounts.map(async (account) => {
    const hashes = runs.filter(({ HookAccount }) => HookAccount === account).map(({ HookHash }) => HookHash);
    const before = await findChain(network, account, ledger - 1);
    if (before && hashes.every((hash) => before.includes(hash))) return [account, before];
    return [account, (await findChain(network, account, ledger)) ?? before];
  }));
  return Object.fromEntries(chains);
}
