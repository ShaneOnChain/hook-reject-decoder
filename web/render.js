// Draws a report. Everything from the ledger goes in as text, never as HTML, because a Hook can
// return anything it likes.

import { NETWORKS } from '../src/decode.js';
import { HOOK_RESULTS, isCodeName } from '../src/report.js';
import { printable } from '../src/text.js';
import { count } from '../src/values.js';

export function el(tag, attributes, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes ?? {})) if (value != null) node.setAttribute(name, value);
  node.append(...children.flat(Infinity).filter((child) => child != null && child !== false));
  return node;
}

const ledger = (text) => el('span', { class: 'ledger' }, text);
/** The decoder's own words after a value from the ledger. */
const aside = (text) => [' ', el('i', null, `(${text})`)];
const decodeLink = (hash) => el('a', { href: `?tx=${hash}` }, hash);
const fields = (rows) =>
  el('dl', { class: 'fields' }, rows.filter(Boolean).map(([name, ...value]) => el('div', null, el('dt', null, name), el('dd', null, value))));

/** Sets the values and addresses inside a sentence apart, so they can be read and copied exactly. */
const prose = (text) =>
  text.split(/(\b(?:[0-9A-F]{8,}|r[1-9A-HJ-NP-Za-km-z]{24,34})\b)/).map((part, index) => (index % 2 ? el('code', null, part) : part));

/** What a Hook said, safe to show, or null when it said nothing. */
const words = ({ message, HookReturnString }) => {
  if (message === null) return `0x${HookReturnString}`;
  return message ? printable(message) : null;
};

/** "dao_payout.c, line 761" for a link to a line, else the address without https. */
function nameOfSource(url) {
  const [, file, line] = url.match(/([^/]+)#L(\d+)$/) ?? [];
  return file ? `${file}, line ${line}` : url.replace('https://', '');
}

function summary({ headline, message, why, fix, source, verdict, executions, answer, ...report }, heading) {
  const name = executions[answer]?.name;
  const said = verdict === 'failed' || !executions[answer] ? message : words(executions[answer]);
  return el('header', { class: 'verdict' },
    el('p', { class: 'facts' },
      el('strong', { class: `ledger ${report.result === 'tesSUCCESS' ? 'yes' : 'no'}` }, report.result),
      el('span', null, NETWORKS[report.network].label, report.ledger && ` ledger ${report.ledger.toLocaleString('en-US')}`),
      report.date && el('time', { datetime: report.date }, `${new Date(report.date).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })} UTC`),
      !report.final && el('span', null, 'Not final yet. ', el('a', { href: `?tx=${report.hash}` }, 'Check again')),
    ),
    el(heading, { tabindex: '-1' }, isCodeName(name) && headline.startsWith(name) ? [ledger(name), headline.slice(name.length)] : headline),
    said && el('p', { class: 'said ledger' }, el('mark', null, said)),
    (why || fix) && el('dl', { class: 'notes' },
      why && el('div', null, el('dt', null, verdict === 'accepted' ? 'What it means' : 'Why'), el('dd', null, prose(why))),
      fix && el('div', null, el('dt', null, 'What to change'), el('dd', null, prose(fix))),
    ),
    verdict === 'rejected' && !why && el('p', { class: 'unknown' }, 'That is the Hook\'s own message. There are no notes for it yet, so compare it with what was sent, below.'),
    source && el('p', { class: 'source' }, source.includes('#L') ? 'The line that rejected it: ' : 'The source code: ', el('a', { href: source }, nameOfSource(source))),
  );
}

const WHEN = {
  weak: 'ran after the transaction was applied, so it could not reject it',
  callback: 'a callback: the Hook hears how a transaction it sent turned out',
};

function run(execution, isAnswer) {
  const said = words(execution);
  const slot = execution.slot ?? '?';
  return el('li', { 'data-outcome': execution.outcome },
    el('span', { class: `slot ${isAnswer ? 'answer' : 'ran'}` }, el('span', { class: 'spoken' }, 'Slot '), String(slot)),
    el('div', null,
      el('p', { class: 'who' },
        el('b', { class: isCodeName(execution.name) ? 'ledger' : null }, execution.name ?? 'Unnamed Hook'),
        el('span', { class: 'outcome' }, execution.outcome),
        WHEN[execution.run] && el('span', { class: 'when' }, WHEN[execution.run]),
      ),
      el('p', { class: 'words ledger' }, said ? (isAnswer ? el('mark', null, said) : said) : el('i', null, 'No message')),
      fields([
        ['HookAccount', execution.HookAccount],
        ['HookHash', execution.HookHash],
        ['HookResult', String(execution.HookResult), aside(HOOK_RESULTS[execution.HookResult])],
        ['HookReturnCode', execution.HookReturnCode, aside(`${execution.code} in decimal${execution.codeName ? `, ${execution.codeName}` : ''}`)],
        ['HookReturnString', execution.HookReturnString || el('i', null, 'empty')],
        ...execution.emitted.map((hash) => ['EmittedTxnID', decodeLink(hash)]),
      ]),
    ),
  );
}

/** Every slot on the account, with the ones that ran filled in. */
const strip = (slots, runs, answer) =>
  el('ol', { class: 'strip', 'aria-hidden': 'true' }, slots.map((slot) => {
    const here = runs.filter((execution) => execution.slot === slot);
    const state = !here.length ? 'skipped' : here.includes(answer) ? 'answer' : 'ran';
    return el('li', { class: `slot ${state}` }, String(slot));
  }));

/** The runs in order, with a heading each time the ledger moves on to another account's Hooks. */
function chain({ executions, installed, answer, account, destination }, heading) {
  if (!executions.length) return null;
  const groups = [];
  for (const execution of executions) {
    if (groups.at(-1)?.[0].HookAccount !== execution.HookAccount) groups.push([]);
    groups.at(-1).push(execution);
  }
  return el('section', { class: 'chain' },
    el(heading, null, executions.length > 1 ? 'The Hooks, in the order they ran' : 'The Hook that ran'),
    groups.map((runs) => {
      const owner = runs[0].HookAccount;
      const slots = installed[owner] ?? [];
      const role = owner === account ? 'the sender, ' : owner === destination ? 'the destination, ' : '';
      const ran = new Set(runs.map(({ slot }) => slot)).size;
      return [
        el('p', { class: 'owner' }, `On ${role}`, ledger(owner), slots.length > 1 && `. ${ran === slots.length ? `All ${ran}` : `${ran} of its ${slots.length}`} Hooks ran.`),
        slots.length > 1 && strip(slots, runs, executions[answer]),
        el('ol', { class: 'runs' }, runs.map((execution) => run(execution, execution === executions[answer]))),
      ];
    }),
    executions.some(({ slot }) => slot === null) && el('p', { class: 'owner' }, 'A ? means the ledger could not tell which slot the Hook was in.'),
  );
}

function sent({ type, amount, account, destination, emittedBy, parameters }, heading) {
  return el('section', { class: 'sent' },
    el(heading, null, 'What was sent'),
    fields([
      ['TransactionType', type],
      amount && ['Amount', printable(amount)],
      ['Account', account],
      destination && ['Destination', destination],
      emittedBy && ['EmitParentTxnID', decodeLink(emittedBy), aside('the transaction whose Hook sent this one')],
    ]),
    parameters.length > 0 && el('ul', { class: 'parameters' }, parameters.map(({ name, bytes, value, kind, reads }) =>
      el('li', { class: name.length > 16 ? 'long' : null },
        el('b', { class: 'ledger' }, name),
        el('span', null, count(bytes, 'byte')),
        el('div', null,
          reads && reads !== value && el('p', { class: kind === 'text' || kind === 'account' ? 'ledger' : null }, reads),
          el('p', { class: `ledger ${reads && reads !== value ? 'hex' : ''}` }, value || el('i', null, 'empty')),
        ),
      ),
    )),
  );
}

function raw({ executions }) {
  if (!executions.length) return null;
  const onLedger = executions.map((execution) => ({
    HookExecution: Object.fromEntries(Object.entries(execution).filter(([key]) => /^[A-Z]/.test(key))),
  }));
  return el('details', { class: 'raw' },
    el('summary', null, 'The metadata, unchanged'),
    el('pre', { class: 'ledger', tabindex: '0' }, JSON.stringify({ HookExecutions: onLedger }, null, 2)),
  );
}

/** @param {1|2} level  the heading level the report starts at */
export function render(report, level) {
  const copy = el('button', { type: 'button', class: 'copy', 'aria-live': 'polite' }, 'Copy link');
  copy.addEventListener('click', async () => {
    const link = new URL(`?tx=${report.hash}`, location.href).href;
    copy.textContent = await navigator.clipboard.writeText(link).then(() => 'Link copied', () => 'Could not copy');
    setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
  });
  return [
    summary(report, `h${level}`),
    el('p', { class: 'actions' }, copy, el('a', { href: NETWORKS[report.network].explorer + report.hash }, 'Open in an explorer')),
    chain(report, `h${level + 1}`),
    sent(report, `h${level + 1}`),
    raw(report),
  ].filter(Boolean);
}
