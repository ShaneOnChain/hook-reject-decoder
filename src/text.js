// Hex, text and addresses, using only what Node and browsers already have.

export const bytesOf = (hex) =>
  Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

export const hexOf = (bytes) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').toUpperCase();

/**
 * Hex to UTF-8, or null when the bytes are not text.
 * C strings often carry their closing zero byte along. It is not part of the message, so it is dropped.
 */
export function textOf(hex) {
  const bytes = bytesOf(hex);
  try {
    // Checked as a stream, because the ledger cuts a message at 256 bytes, maybe inside its last character.
    new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
  } catch {
    return null;
  }
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes).replace(/\0+$/, '');
}

const escapeUnits = (char) =>
  char.split('').map((unit) => `\\u${unit.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');

/**
 * Shows control and direction-changing characters as escapes. A Hook can return any bytes it
 * likes, and they must not be able to drive a terminal or reorder the words on a page.
 */
export const printable = (text) =>
  text.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (char) =>
    ({ '\n': '\\n', '\r': '\\r', '\t': '\\t' })[char] ?? escapeUnits(char));

/** JSON with the same characters escaped. It parses back to exactly the same value. */
export const printableJson = (value) =>
  JSON.stringify(value, null, 2).replace(/(?!\n)[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, escapeUnits);

export const isPrintable = (text) => Boolean(text) && printable(text) === text;

const ALPHABET = 'rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz';

async function checksum(hex) {
  const once = await crypto.subtle.digest('SHA-256', bytesOf(hex));
  const twice = await crypto.subtle.digest('SHA-256', once);
  return hexOf(new Uint8Array(twice, 0, 4));
}

/** A 20 byte AccountID, as hex, to its r-address. */
export async function addressOf(accountId) {
  const payload = `00${accountId}`;
  const leadingZeros = payload.match(/^(00)*/)[0].length / 2;
  let address = '';
  for (let n = BigInt(`0x${payload}${await checksum(payload)}`); n > 0n; n /= 58n) {
    address = ALPHABET[Number(n % 58n)] + address;
  }
  return ALPHABET[0].repeat(leadingZeros) + address;
}

/** An r-address to its 20 byte AccountID, as hex, or null when it is not a valid address. */
export async function accountIdOf(address) {
  if (!/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(address)) return null;
  let n = 0n;
  for (const char of address) n = n * 58n + BigInt(ALPHABET.indexOf(char));
  const hex = n.toString(16).toUpperCase().padStart(50, '0');
  if (hex.length !== 50) return null;
  return (await checksum(hex.slice(0, 42))) === hex.slice(42) ? hex.slice(2, 42) : null;
}
