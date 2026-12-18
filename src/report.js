// Turns a transaction and its metadata into a report. No network here, so every rule below can be
// checked against saved transactions.

import { explain } from './explain.js';
import { nameOf, projectOf } from './known/index.js';
import { HOOK_ERRORS, LEDGER_RESULTS } from './results.js';
import { readParameter, xah } from './values.js';
import { textOf } from './text.js';

const RIPPLE_EPOCH = 946_684_800;

/** What HookResult means, by number. Names from xahaud's ExitType. */
export const HOOK_RESULTS = ['unset', 'wasm error', 'rollback', 'accept'];
const ACCEPT = 3;

/**
 * A strong run happens before the transaction is applied and can reject it. A weak run or a
 * callback happens afterwards and can only undo its own work. Older metadata has no Flags.
 */
function runOf(flags) {
  if (flags === undefined) return null;
  if (flags & 2) return 'callback';
  return flags & 1 ? 'strong' : 'weak';
}

/** The ledger stores a negative code as the top bit plus the size of the number, not as two's complement. */
function codeOf(hex) {
  const stored = BigInt(`0x${hex}`);
  const signBit = 1n << 63n;
  const code = stored < signBit ? stored : signBit - stored;
  return Number.isSafeInteger(Number(code)) ? Number(code) : String(code);
}

function outcomeOf({ HookResult, run }, txRejected) {
  if (HookResult === ACCEPT) return 'accepted';
  if (txRejected && run !== 'weak' && run !== 'callback') return 'rejected';
  return ['ended without an answer', 'crashed', 'rolled back'][HookResult];
}

/**
 * Metadata names a Hook by its hash, never by its slot. One pass goes through an account's chain in
 * slot order, so each run has an earliest and a latest slot it can have come from. When those differ,
 * the same Hook is installed more than once and the ledger does not say which copy ran: null.
 */
function matchSlots(hashes, chain) {
  let slot = 0;
  const earliest = hashes.map((hash) => {
    while (slot < chain.length && chain[slot] !== hash) slot += 1;
    return slot++;
  });
  slot = chain.length - 1;
  const latest = [...hashes].reverse().map((hash) => {
    while (slot >= 0 && chain[slot] !== hash) slot -= 1;
    return slot--;
  }).reverse();
  return earliest.map((each, index) => (each === latest[index] ? each : null));
}

function findSlots(runs, chains) {
  const passes = new Map();
  for (const onLedger of runs) {
    const pass = `${onLedger.HookAccount} ${runOf(onLedger.Flags)}`;
    passes.set(pass, [...(passes.get(pass) ?? []), onLedger]);
  }
  const slots = new Map();
  for (const pass of passes.values()) {
    const found = matchSlots(pass.map(({ HookHash }) => HookHash), chains[pass[0].HookAccount] ?? []);
    pass.forEach((onLedger, index) => slots.set(onLedger, found[index]));
  }
  return slots;
}

function readExecutions({ TransactionResult, HookExecutions = [], HookEmissions = [] }, chains) {
  const emissions = HookEmissions.map(({ HookEmission }) => HookEmission.EmittedTxnID);
  const runs = HookExecutions
    .map(({ HookExecution }) => HookExecution)
    .sort((a, b) => a.HookExecutionIndex - b.HookExecutionIndex);
  const slots = findSlots(runs, chains);

  return runs.map((onLedger) => {
    const run = runOf(onLedger.Flags);
    const slot = slots.get(onLedger);
    const code = codeOf(onLedger.HookReturnCode);
    const emitted = emissions.splice(0, onLedger.HookEmitCount);
    return {
      slot,
      name: nameOf({ ...onLedger, slot }),
      run,
      outcome: outcomeOf({ ...onLedger, run }, TransactionResult === 'tecHOOK_REJECTED'),
      message: textOf(onLedger.HookReturnString),
      code,
      codeName: HOOK_ERRORS[code] ?? null,
      // A failed transaction keeps the record of what its Hooks sent, but the sending is undone. Only a
      // callback comes after that point.
      emitted: TransactionResult === 'tesSUCCESS' || run === 'callback' ? emitted : [],
      ...onLedger,
    };
  });
}

/** What a Hook says when it only passes a transaction on, or tidies up after another Hook's work. */
const ROUTING = /^Routed to /;
const HOUSEKEEPING =
  /nothing to do|\b(pass|passing|pass-through|ignored|ignoring|skipped|idle|no-op|outgoing)\b|^Refunds done|^Some refunds are waiting/i;

const indexOrNull = (index) => (index >= 0 ? index : null);

/**
 * Which run to read first. A rejection is one Hook's doing, so it is that one. When the ledger refused
 * the transaction no Hook is to blame, but a callback may say what happens next. Otherwise it is the
 * last Hook that did the work, leaving out routers and housekeeping. XahauDAO needs both: its router
 * speaks before every action and its refund Hook after nearly every one.
 */
function pickAnswer(verdict, executions) {
  if (verdict === 'rejected') return indexOrNull(executions.findIndex(({ outcome }) => outcome === 'rejected'));
  if (verdict === 'failed') return indexOrNull(executions.findLastIndex(({ run, message }) => run === 'callback' && message));

  const strong = executions.filter(({ run }) => run === 'strong');
  const spoke = (strong.length ? strong : executions).filter(({ message }) => message);
  const answer =
    spoke.findLast(({ message }) => !ROUTING.test(message) && !HOUSEKEEPING.test(message)) ??
    spoke.findLast(({ message }) => !ROUTING.test(message)) ??
    spoke.at(-1);
  return indexOrNull(executions.indexOf(answer));
}

function verdictOf(result, executions) {
  if (result === 'tecHOOK_REJECTED') return 'rejected';
  if (result !== 'tesSUCCESS') return 'failed';
  return executions.length ? 'accepted' : 'no hooks';
}

/** Which slots hold a Hook, per account, so a reader can see the ones that did not run. */
const installedIn = (chains) =>
  Object.fromEntries(Object.entries(chains).map(([account, chain]) => [
    account,
    (chain ?? []).flatMap((hash, slot) => (hash ? [slot] : [])),
  ]));

const short = (text) => `${text.slice(0, 6)}…${text.slice(-4)}`;

/** Some names are the Hook's file name, like dao_vote. Others describe it, like Evernode reputation. */
export const isCodeName = (name) => /^\w+_\w+$/.test(name ?? '');

/** A Hook in a sentence: "dao_vote", "The Evernode reputation Hook", "The Hook in slot 2 of rAbcde…wxyz". */
function titleOf({ name, slot, HookAccount }) {
  if (name) return isCodeName(name) ? name : `The ${name} Hook`;
  return slot === null ? `A Hook on ${short(HookAccount)}` : `The Hook in slot ${slot} of ${short(HookAccount)}`;
}

function headlineOf(verdict, executions, answer) {
  switch (verdict) {
    case 'rejected':
      return answer === null
        ? 'Rejected, but no Hook says it was the one'
        : `${titleOf(executions[answer])} rejected this transaction`;
    case 'failed':
      return executions.length ? 'The ledger refused this transaction, not a Hook' : 'The ledger refused this transaction';
    case 'no hooks':
      return 'No Hooks ran in this transaction';
    default:
      return executions.every((execution) => execution.outcome === 'accepted')
        ? 'Every Hook accepted this transaction'
        : 'No Hook rejected this transaction';
  }
}

function amountOf(amount) {
  if (amount === undefined) return null;
  return typeof amount === 'string' ? xah(amount) : `${amount.value} ${amount.currency}`;
}

/**
 * @param {object} input
 * @param {string} input.network  the name of the network the transaction was found on
 * @param {object} input.tx       the answer of a node's `tx` method
 * @param {Record<string, (string|null)[]|null>} [input.chains]  HookHash per slot, by account
 * @returns {Promise<import('./decode.js').Report>}
 */
export async function buildReport({ network, tx, chains = {} }) {
  const { meta } = tx;
  const result = meta.TransactionResult;
  const executions = readExecutions(meta, chains);
  const verdict = verdictOf(result, executions);
  const answer = pickAnswer(verdict, executions);
  const project = projectOf(executions[answer] ?? executions.at(-1), executions);
  const parameters = await Promise.all(
    (tx.HookParameters ?? []).map(({ HookParameter }) => readParameter(HookParameter, project?.parameters)),
  );

  const report = {
    hash: tx.hash,
    network,
    ledger: tx.ledger_index ?? null,
    date: tx.date === undefined ? null : new Date((tx.date + RIPPLE_EPOCH) * 1000).toISOString().replace('.000', ''),
    final: tx.validated === true,
    type: tx.TransactionType,
    account: tx.Account,
    destination: tx.Destination ?? null,
    amount: amountOf(tx.Amount),
    flags: tx.Flags ?? 0,
    emittedBy: tx.EmitDetails?.EmitParentTxnID ?? null,
    result,
    verdict,
    headline: headlineOf(verdict, executions, answer),
    message: verdict === 'failed' ? (LEDGER_RESULTS[result] ?? null) : (executions[answer]?.message ?? null),
    why: null,
    fix: null,
    source: null,
    answer,
    parameters,
    executions,
    installed: installedIn(chains),
  };
  return Object.assign(report, await explain(report, project));
}
