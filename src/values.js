// Reading HookParameter values: hex in, something a person can check out.

import { accountIdOf, addressOf, isPrintable, printable, textOf } from './text.js';

export const count = (n, unit) => `${n} ${unit}${Number(n) === 1 ? '' : 's'}`;

export function xah(drops) {
  const amount = BigInt(drops);
  const fraction = String(amount % 1_000_000n).padStart(6, '0').replace(/0+$/, '');
  return `${(amount / 1_000_000n).toLocaleString('en-US')}${fraction && `.${fraction}`} XAH`;
}

/** Rounds down and says so, because a time just past or just short of a limit must not read as the limit. */
export function duration(seconds) {
  const [unit, size] = [['day', 86_400], ['hour', 3_600], ['minute', 60]].find(([, each]) => seconds >= each) ?? [];
  if (!unit) return count(seconds, 'second');
  const amount = Math.floor((Number(seconds) / size) * 10) / 10;
  const exact = Math.round(amount * size) === Number(seconds);
  return `${count(seconds, 'second')} (${exact ? '' : 'over '}${count(amount, unit)})`;
}

const NUMBERS = {
  number: String,
  percent: (n) => `${n} percent`,
  seconds: duration,
  drops: xah,
};

/** Without notes for the Hook, the kind is a guess from the shape of the value. */
function guessKind(value, bytes) {
  if (bytes > 1 && isPrintable(textOf(value))) return 'text';
  if (bytes === 20) return 'account';
  return bytes > 0 && bytes <= 8 ? 'number' : null;
}

async function read(value, bytes, kind) {
  if (!bytes) return null;
  if (kind === 'text') return printable(textOf(value) ?? '') || null;
  if (kind === 'account') return bytes === 20 ? addressOf(value) : null;
  return NUMBERS[kind]?.(BigInt(`0x${value}`)) ?? null;
}

export async function readParameter({ HookParameterName, HookParameterValue = '' }, known = {}) {
  const text = textOf(HookParameterName);
  const name = isPrintable(text) ? text : HookParameterName;
  const bytes = HookParameterValue.length / 2;
  const kind = known[name]?.kind ?? guessKind(HookParameterValue, bytes);
  return { name, bytes, value: HookParameterValue, kind, reads: await read(HookParameterValue, bytes, kind) };
}

/**
 * What the sender probably meant, when what they sent gives it away: text where a number or an
 * AccountID belongs, decimal digits sent as hex, one byte too many, or leading zeros left off.
 * 40 can be both 64 in hex and a plain 40, so it can name two values, but never one the Hook refuses.
 */
export async function suggest({ value, bytes }, { kind, bytes: size, range: [least, most] = [1, Infinity] }) {
  const text = textOf(value);

  if (kind === 'account') {
    const accountId = text && (await accountIdOf(text));
    if (accountId) return `You sent the r-address as text. Its AccountID is ${accountId}.`;
    if (bytes !== size + 1) return null;
    const trimmed = /^(00|14)/.test(value) ? value.slice(2) : value.endsWith('00') ? value.slice(0, -2) : null;
    return trimmed && `Without the extra byte it is ${trimmed}, which is ${await addressOf(trimmed)}.`;
  }

  if (!(kind in NUMBERS) || !size) return null;
  const asText = /^(3\d)+$/.test(value) ? [text] : [];
  const asHex = [`0x${value}`, value].filter((digits) => /^(0x[0-9A-F]+|\d+)$/.test(digits));
  for (const readings of [asText, asHex]) {
    const fitting = [...new Set(readings.map(BigInt))]
      .map((meant) => [meant, meant.toString(16).toUpperCase().padStart(size * 2, '0')])
      .filter(([meant, hex]) => hex.length === size * 2 && hex !== value && meant >= least && meant <= most);
    if (fitting.length) return fitting.map(([meant, hex]) => `If you meant ${meant}, send ${hex}.`).join(' ');
  }
  return null;
}
