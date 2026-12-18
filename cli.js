#!/usr/bin/env node
// The command line version. Everything it knows comes from src, the same code the web page runs.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { decode, DecodeError, NETWORKS } from './src/decode.js';
import { HOOK_RESULTS } from './src/report.js';
import { printable, printableJson } from './src/text.js';
import { count } from './src/values.js';

const { homepage, version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

const HELP = `Shows which Hook rejected a Xahau transaction, what it said, and what to change.

Usage: hook-reject-decoder <transaction hash or explorer link> [options]

  --json             print the whole report as JSON
  --network <name>   mainnet or testnet. Looks on both when left out
  --node <url>       ask this node instead of the public ones
  --exit-code        exit with 1 when a Hook rejected the transaction
  --help, --version

Exits with 0 when the transaction was decoded, and with 2 when it could not be.`;

const color = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (color ? `\x1b[${code}m${text}\x1b[0m` : text);
const bold = paint('1');
const dim = paint('2');
const marker = paint('30;103');
const outcomeColor = { accepted: paint('32'), rejected: paint('1;31') };

/** Breaks text to the terminal's width and lines every row up under the first. */
function wrap(text, indent) {
  const width = Math.min(process.stdout.columns || 100, 100) - indent;
  const rows = [''];
  for (const word of text.split(' ')) {
    if (rows.at(-1) && rows.at(-1).length + word.length >= width) rows.push(word);
    else rows[rows.length - 1] += (rows.at(-1) && ' ') + word;
  }
  return rows.join(`\n${' '.repeat(indent)}`);
}

/** Name, size and meaning in columns, with the hex underneath when it has been translated. */
function listParameters(parameters) {
  const names = Math.max(...parameters.map(({ name }) => name.length)) + 2;
  const sizes = Math.max(...parameters.map(({ bytes }) => count(bytes, 'byte').length)) + 2;
  return parameters.flatMap(({ name, bytes, value, reads }) => {
    const start = `  ${name.padEnd(names)}${count(bytes, 'byte').padEnd(sizes)}`;
    return reads && reads !== value
      ? [start + printable(reads), dim(' '.repeat(start.length) + value)]
      : [start + value];
  });
}

function describe(report) {
  const lines = [bold(report.headline), ''];
  if (report.message) lines.push(`  ${marker(` ${printable(report.message)} `)}`, '');

  const notes = [['Why', report.why], ['Fix', report.fix], ['Code', report.source]].filter(([, text]) => text);
  for (const [label, text] of notes) lines.push(`  ${bold(label.padEnd(6))}${wrap(text, 8)}`);
  if (report.verdict === 'rejected' && !report.why) {
    lines.push(`  ${wrap('That is the Hook\'s own message. There are no notes for it yet, so compare it with what was sent.', 2)}`);
  }
  if (lines.at(-1)) lines.push('');

  if (report.executions.length) lines.push(bold('Hooks, in the order they ran'));
  for (const run of report.executions) {
    const slot = run.slot === null ? '?' : String(run.slot);
    const kind = { weak: ', ran afterwards (weak)', callback: ', callback' }[run.run] ?? '';
    const said = run.message === null ? `0x${run.HookReturnString}` : printable(run.message) || dim('no message');
    lines.push(
      `  ${slot.padEnd(3)}${bold(run.name ?? 'Unnamed Hook')}  ${(outcomeColor[run.outcome] ?? bold)(run.outcome)}${kind}`,
      `     ${said}`,
      dim(`     HookAccount       ${run.HookAccount}`),
      dim(`     HookHash          ${run.HookHash}`),
      dim(`     HookResult        ${run.HookResult} (${HOOK_RESULTS[run.HookResult]})`),
      dim(`     HookReturnCode    ${run.HookReturnCode} (${run.code}${run.codeName ? `, ${run.codeName}` : ''})`),
      dim(`     HookReturnString  ${run.HookReturnString || '(empty)'}`),
      ...run.emitted.map((hash) => dim(`     Sent transaction  ${hash}`)),
      '',
    );
  }
  if (report.executions.some(({ slot }) => slot === null)) lines.push('A ? means the ledger could not tell which slot the Hook was in.', '');

  const { type, account, destination, amount, parameters } = report;
  lines.push(bold('What was sent'), `  ${type}${amount ? ` of ${printable(amount)}` : ''} from ${account}${destination ? ` to ${destination}` : ''}`);
  if (report.emittedBy) lines.push(`  by a Hook, in transaction ${report.emittedBy}`);
  if (parameters.length) lines.push(...listParameters(parameters));

  const network = NETWORKS[report.network];
  lines.push('', [`${report.result} on ${network?.label ?? report.network}`, report.ledger && `ledger ${report.ledger}`, report.date, !report.final && 'not final yet'].filter(Boolean).join(', '));
  if (network) lines.push(dim(`${homepage}?tx=${report.hash}`));
  return lines.join('\n');
}

const options = {
  json: { type: 'boolean' },
  network: { type: 'string' },
  node: { type: 'string' },
  'exit-code': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

function networksFor({ network, node }) {
  if (node) {
    if (!URL.canParse(node)) throw new DecodeError('usage', `--node needs a web address, such as http://localhost:5005. This is not one: ${node}`);
    return { [network ?? 'node']: { label: node, node } };
  }
  if (!network) return NETWORKS;
  if (!NETWORKS[network]) throw new DecodeError('usage', `--network is ${Object.keys(NETWORKS).join(' or ')}. There is no "${network}".`);
  return { [network]: NETWORKS[network] };
}

async function main() {
  const { values, positionals } = parseArgs({ options, allowPositionals: true });
  if (values.version) return console.log(version);
  if (values.help) return console.log(HELP);
  if (positionals.length !== 1) throw new DecodeError('usage', 'Give one transaction hash. See --help.');

  const report = await decode(positionals[0], networksFor(values));
  console.log(values.json ? printableJson(report) : describe(report));
  if (values['exit-code'] && report.verdict === 'rejected') process.exitCode = 1;
}

main().catch((error) => {
  const badOption = error.code?.startsWith('ERR_PARSE_ARGS');
  if (!badOption && !(error instanceof DecodeError)) throw error;
  const code = badOption ? 'usage' : error.code;
  const message = badOption ? `${error.message.split('. ')[0]}. See --help.` : error.message;
  if (process.argv.includes('--json')) console.log(printableJson({ error: code, message }));
  else console.error(printable(message));
  process.exitCode = 2;
});
