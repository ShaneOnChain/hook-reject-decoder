// Why it happened and what to change. Notes for a known project come first, then rules that hold for
// any Hook. When nothing fits it says nothing: the Hook's own message beats a guess.

import { sourceOf } from './known/index.js';
import { count, duration, suggest } from './values.js';

const PARTIAL_PAYMENT = 0x00020000;
const TELL_THE_AUTHOR = 'Only the Hook\'s author can fix that. Send them this transaction\'s hash.';

/**
 * Endings without a message. Each rule returns [why, fix], or null when it does not apply.
 * HookResult and the codes are from xahaud's Enum.h.
 */
function withoutMessage({ HookResult, code, codeName, message }) {
  if (HookResult === 1) return ['The Hook crashed before it could answer. The ledger treats that as a rejection.', TELL_THE_AUTHOR];
  if (HookResult === 0) return ['The Hook ended without accepting or rejecting. The ledger treats that as a rejection.', TELL_THE_AUTHOR];
  if (message === null) return ['The Hook answered with bytes that are not text. They are shown as hex.', null];
  if (message) return null;
  switch (codeName) {
    case 'GUARD_VIOLATION':
      return [
        'A loop in the Hook ran more often than the Hook had declared, so the ledger stopped it (a guard violation).',
        `If the transaction carries a list or a long text, try a shorter one. Otherwise: ${TELL_THE_AUTHOR}`,
      ];
    case 'OUT_OF_BOUNDS':
      return ['The Hook left no message and the code -1. That is also what the ledger fills in when a Hook ends without an answer.', TELL_THE_AUTHOR];
    case 'RESERVE_INSUFFICIENT':
      return [
        'The Hook left no message. Its code, -38, means an account does not have the reserve to store more Hook state.',
        'Send more XAH to the account the Hook is on, then send this again.',
      ];
    default:
      return codeName
        ? [`The Hook left no message. Its code, ${code}, is what the Hook API calls ${codeName}.`, TELL_THE_AUTHOR]
        : [`The Hook left no message, only the return code ${code}.`, 'Many Hooks use the code for the line in their source that rejected. Their author can look it up.'];
  }
}

/** "ID param is missing or is not 8 bytes", "THRESH must be 1 byte from 10 to 100", and the like. */
async function parameterProblem({ message, find, known }) {
  const name = message.match(/^([A-Z][A-Z0-9_]*)(?: param(?:eter)?)? (?:is missing|must (?:be|hold))\b/)?.[1];
  const parameter = name && find(name);
  const spec = known[name];
  if (!name || !(spec || parameter || /\bparam/i.test(message))) return null;

  const size = spec?.bytes ?? Number(message.match(/(?:is not|must be) (\d+) bytes?\b/)?.[1] ?? 0);
  const range = message.match(/\b(?:from|at least|at most|above) .+$/)?.[0] ?? message.match(/must be (\d+ \w+ to .+)$/)?.[1];
  const ask = [
    `Send ${name}${size ? ` as exactly ${count(size, 'byte')}` : ''}`,
    spec && `${size ? ': ' : ' as '}${spec.is}`,
    range && `, ${/^\d/.test(range) ? `from ${range}` : range}`,
  ].filter(Boolean).join('');
  const hint = parameter?.bytes && spec && (await suggest(parameter, spec));
  return [whatWasSent(name, parameter, size), `${ask}.${hint ? ` ${hint}` : ''}`];
}

function whatWasSent(name, parameter, size) {
  if (!parameter) return `This transaction has no ${name} parameter.`;
  const { bytes, value, reads } = parameter;
  if (!bytes) return `${name} was sent empty. To the ledger that is the same as not sending it.`;
  if (!size) return `${name} was sent as ${count(bytes, 'byte')}${reads?.length <= 64 ? `: ${reads}` : '.'}`;
  if (bytes !== size) return `${name} was sent as ${count(bytes, 'byte')}. The Hook reads exactly ${size}.`;
  return `${name} was sent as ${value}${reads && reads !== value ? `, which reads as ${reads}` : ''}. The Hook does not allow that.`;
}

const refusedPartialPayment = ({ message, report }) =>
  /partial payment/i.test(message) && report.type === 'Payment' && report.flags & PARTIAL_PAYMENT
    ? ['The Payment has the tfPartialPayment flag, so it could deliver less than its Amount. This Hook refuses that.',
      'Clear the tfPartialPayment flag (0x00020000) and send it again.']
    : null;

function claimedTooEarly({ message, report }) {
  const seconds = message.match(/^You must wait (\d+) seconds$/)?.[1];
  return seconds && report.type === 'ClaimReward'
    ? [`The reward can be claimed once per period, and this claim came ${duration(BigInt(seconds))} too early.`, 'Claim again when that time has passed.']
    : null;
}

function sourceFile({ message, code }) {
  const file = message.match(/^(?:.*[\\/])?([\w.-]+\.(?:c|cc|cpp|h|rs|ts|js))$/)?.[1];
  return file
    ? [`This Hook names a place in its source code instead of giving a reason: ${file}, line ${code}. A check there failed.`,
      'Look up that line in the source of this exact build. Line numbers move from one version to the next.']
    : null;
}

const ANY_HOOK = [parameterProblem, refusedPartialPayment, claimedTooEarly, sourceFile];

/** A project's note for a message. Its parts are text, or functions of what was sent. */
function noteFor(notes, context) {
  const note = notes.find(([pattern]) => (typeof pattern === 'string' ? pattern === context.message : pattern.test(context.message)));
  return note && note.slice(1).map((part) => (typeof part === 'function' ? part(context) : part));
}

async function explainRejection(execution, context, project) {
  const silent = withoutMessage(execution);
  if (silent) return silent;
  const note = noteFor(project?.rejections ?? [], context);
  if (note) return note;
  for (const rule of ANY_HOOK) {
    const found = await rule(context);
    if (found) return found;
  }
  return [];
}

function explainFailure(executions, meaning) {
  if (executions.some(({ run }) => run === 'strong')) {
    return 'The Hooks let it through, but the ledger could not carry it out. What those Hooks changed or sent was undone too.';
  }
  if (executions.some(({ run }) => run === 'callback')) {
    return ['A Hook sent this transaction. It failed, and the Hook was told so in the callback below.', meaning].filter(Boolean).join(' ');
  }
  return null;
}

/** @returns {Promise<{ why: string|null, fix: string|null, source: string|null }>} */
export async function explain(report, project) {
  const { verdict, answer, parameters, executions } = report;
  const execution = executions[answer];

  if (verdict === 'rejected' && !execution) {
    return {
      why: 'No run in the metadata rejected it. The ledger also records a rejection when it can\'t save what the Hooks changed, or when a Hook fails before it can report.',
      fix: 'Send it again in a later ledger. If it keeps failing, send this transaction\'s hash to the Hook\'s author.',
      source: null,
    };
  }

  // The ledger gives a Hook the first parameter with a name, and treats an empty one as not sent.
  const find = (name) => parameters.find((parameter) => parameter.name === name);
  const sent = (name) => (find(name)?.bytes ? find(name) : undefined);
  const context = {
    report,
    message: execution?.message ?? '',
    code: execution?.code,
    known: project?.parameters ?? {},
    amount: report.amount ?? 'nothing',
    find,
    sent,
    value: (name) => sent(name)?.reads ?? sent(name)?.value ?? 'nothing',
  };

  if (verdict === 'rejected') {
    const [why = null, fix = null] = await explainRejection(execution, context, project);
    return { why, fix, source: sourceOf(execution) };
  }
  const [meaning = null] = noteFor(project?.results ?? [], context) ?? [];
  return { why: verdict === 'failed' ? explainFailure(executions, meaning) : meaning, fix: null, source: null };
}
