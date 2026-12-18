import { decode, DecodeError, hashIn } from '../src/decode.js';
import { buildReport } from '../src/report.js';
import { EXAMPLES } from './examples.js';
import { el, render } from './render.js';

const form = document.querySelector('form');
const input = document.querySelector('#tx');
const button = form.querySelector('button');
const problem = document.querySelector('#problem');
const reportArea = document.querySelector('#report');
const exampleLabel = document.querySelector('#example-label');
const TITLE = document.title;

const reports = new Map(); // A decoded transaction never changes, so going back to one is instant.

async function reportFor(hash) {
  if (reports.has(hash)) return reports.get(hash);
  const example = EXAMPLES.find((each) => each.hash === hash);
  const report = example
    ? await buildReport(await (await fetch(new URL(`../examples/${example.file}.json`, import.meta.url))).json())
    : await decode(hash);
  if (report.final) reports.set(hash, report);
  return report;
}

function explainProblem(error) {
  const known = error instanceof DecodeError;
  if (!known) console.error(error);
  const message = known ? error.message : 'Something went wrong on this page. Reload it, or try again in a moment.';
  problem.replaceChildren(el('p', null, message), ...(error.code === 'not-found' ? [
    el('ul', null,
      el('li', null, 'A transaction shows up once it is in a ledger. One that failed before that, with a tel, tem, tef or ter result, leaves no record.'),
      el('li', null, 'The public Testnet node keeps about two months of history.'),
    ),
  ] : []));
}

let latest = 0;

/** Shows the transaction in the address bar, or the first example when there is none. */
async function show({ moveFocus = true } = {}) {
  const turn = ++latest;
  const asked = new URLSearchParams(location.search).get('tx');
  problem.replaceChildren();
  input.value = asked ?? '';
  document.body.classList.toggle('decoding', Boolean(asked));
  button.textContent = asked ? 'Looking…' : 'Decode';
  reportArea.ariaBusy = 'true';
  try {
    const report = await reportFor(asked ? hashIn(asked) : EXAMPLES[0].hash);
    if (turn !== latest) return;
    reportArea.replaceChildren(...render(report, asked ? 1 : 2));
    reportArea.hidden = false;
    exampleLabel.hidden = Boolean(asked);
    document.title = asked ? `${report.headline} · ${TITLE}` : TITLE;
    if (asked && moveFocus) reportArea.querySelector('h1').focus({ preventScroll: true });
  } catch (error) {
    if (turn !== latest) return;
    reportArea.hidden = true;
    exampleLabel.hidden = true;
    document.title = TITLE;
    explainProblem(error);
  } finally {
    if (turn === latest) {
      button.textContent = 'Decode';
      reportArea.ariaBusy = 'false';
    }
  }
}

function goTo(query) {
  if (query !== location.search) history.pushState(null, '', query);
  scrollTo(0, 0);
  show();
}

/** The hash in the input, so a pasted explorer link still makes a short address to share. */
function typedHash() {
  try {
    return hashIn(input.value);
  } catch {
    return null;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  goTo(`?tx=${typedHash() ?? encodeURIComponent(input.value.trim())}`);
});

// Pasting a whole hash is as good as pressing the button.
input.addEventListener('paste', () => setTimeout(() => typedHash() && form.requestSubmit()));

// Links between transactions stay on the page, unless the reader asks for a new tab.
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="?tx="]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
  event.preventDefault();
  goTo(link.getAttribute('href'));
});

addEventListener('popstate', () => show());

document.querySelector('#examples').append(...EXAMPLES.map(({ hash, label, where }) =>
  el('li', null, el('a', { href: `?tx=${hash}` }, label), el('span', null, where))));

show({ moveFocus: false });
